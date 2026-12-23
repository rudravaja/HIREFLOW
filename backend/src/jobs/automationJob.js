import { Internship } from '../models/Internship.js';
import { Interview } from '../models/Interview.js';
import { Onboarding } from '../models/Onboarding.js';
import { Notification } from '../models/Notification.js';
import { Setting } from '../models/Setting.js';
import { notifyRoles, createNotification } from '../services/notificationService.js';
import { sendEmail, buildInterviewReminderEmail } from '../services/emailService.js';

export const runAutomationChecks = async () => {
  const now = new Date();
  const setting = await Setting.findOne({ key: 'global' }).lean();
  const alertDays = setting?.internshipAlertDaysBeforeEnd ?? 7;

  const alertCutoff = new Date(now.getTime() + alertDays * 24 * 60 * 60 * 1000);

  // 1. Check internships ending within alertDays
  const endingInternships = await Internship.find({
    status: 'Active',
    endDate: { $lte: alertCutoff },
    'completionReview.approved': false,
  })
    .populate('candidateId', 'fullName')
    .lean();

  let internshipAlertsSent = 0;
  for (const intern of endingInternships) {
    const alreadyNotified = await Notification.exists({
      type: 'internship',
      'relatedEntity.entityId': intern._id,
      createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    });
    if (!alreadyNotified) {
      await notifyRoles({
        roles: ['admin'],
        title: 'Internship Completion Review Pending',
        message: `${intern.candidateId?.fullName || intern.internshipCode}'s internship ends on ${new Date(intern.endDate).toLocaleDateString()}. Review completion.`,
        type: 'internship',
        relatedEntity: { entityType: 'Internship', entityId: intern._id },
      });
      internshipAlertsSent++;
    }
  }

  // 2. Check upcoming interviews in the next 24 hours
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const upcomingInterviews = await Interview.find({
    status: 'scheduled',
    scheduledAt: { $gte: now, $lte: in24Hours },
  })
    .populate('candidateId', 'fullName email')
    .populate('interviewerId', 'name email')
    .populate('jobId', 'title')
    .lean();

  let interviewRemindersSent = 0;
  let interviewReminderEmailsSent = 0;
  for (const interview of upcomingInterviews) {
    const alreadyNotified = await Notification.exists({
      recipientId: interview.interviewerId?._id || interview.interviewerId,
      type: 'interview',
      'relatedEntity.entityId': interview._id,
      title: 'Upcoming Interview Reminder',
      createdAt: { $gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) },
    });
    if (!alreadyNotified) {
      await createNotification({
        recipientId: interview.interviewerId?._id || interview.interviewerId,
        title: 'Upcoming Interview Reminder',
        message: `Reminder: ${interview.roundName} with ${interview.candidateId?.fullName || 'Candidate'} at ${new Date(interview.scheduledAt).toLocaleString()}`,
        type: 'interview',
        relatedEntity: { entityType: 'Interview', entityId: interview._id },
      });
      interviewRemindersSent++;
    }

    const jobTitle = interview.jobId?.title || 'Applied Position';
    const roundLabel = interview.customRoundName
      ? `${interview.roundName} (${interview.customRoundName})`
      : interview.roundName;

    const candRem = buildInterviewReminderEmail({
      recipientName: interview.candidateId?.fullName || 'Candidate',
      isCandidate: true,
      candidateName: interview.candidateId?.fullName || 'Candidate',
      interviewerName: interview.interviewerId?.name || 'Interviewer',
      jobTitle,
      roundName: roundLabel,
      scheduledAt: interview.scheduledAt,
      endAt: interview.endAt,
      meetingPlatform: interview.meetingPlatform,
      meetingLink: interview.meetingLink,
    });
    const intRem = buildInterviewReminderEmail({
      recipientName: interview.interviewerId?.name || 'Interviewer',
      isCandidate: false,
      candidateName: interview.candidateId?.fullName || 'Candidate',
      interviewerName: interview.interviewerId?.name || 'Interviewer',
      jobTitle,
      roundName: roundLabel,
      scheduledAt: interview.scheduledAt,
      endAt: interview.endAt,
      meetingPlatform: interview.meetingPlatform,
      meetingLink: interview.meetingLink,
    });

    const [cRes, iRes] = await Promise.all([
      sendEmail({
        to: interview.candidateId?.email,
        ...candRem,
        eventType: 'INTERVIEW_REMINDER_24H_CANDIDATE',
        entityType: 'Interview',
        entityId: interview._id,
        dedupeKey: `interview_reminder_24h_cand:${interview._id}`,
      }),
      sendEmail({
        to: interview.interviewerId?.email,
        ...intRem,
        eventType: 'INTERVIEW_REMINDER_24H_INTERVIEWER',
        entityType: 'Interview',
        entityId: interview._id,
        dedupeKey: `interview_reminder_24h_int:${interview._id}`,
      }),
    ]);
    if (cRes.sent) interviewReminderEmailsSent++;
    if (iRes.sent) interviewReminderEmailsSent++;
  }

  // 3. Pending onboarding count
  const pendingOnboardingCount = await Onboarding.countDocuments({
    status: { $in: ['Pending', 'In Progress'] },
  });

  return {
    checkedAt: now.toISOString(),
    endingInternshipsCount: endingInternships.length,
    internshipAlertsSent,
    upcomingInterviewsCount: upcomingInterviews.length,
    interviewRemindersSent,
    interviewReminderEmailsSent,
    pendingOnboardingCount,
  };
};

export const startAutomationScheduler = () => {
  // Run once 10s after startup, then every 6 hours
  const timer = setTimeout(() => {
    runAutomationChecks().catch((err) => console.error('Automation check error:', err.message));
  }, 10000);
  timer.unref();

  const interval = setInterval(() => {
    runAutomationChecks().catch((err) => console.error('Automation check error:', err.message));
  }, 6 * 60 * 60 * 1000);
  interval.unref();
};
