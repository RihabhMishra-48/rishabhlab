import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { Onboarding } from '../models/StudentProfile';
import { Roadmap } from '../models/Roadmap';
import { DailyMission } from '../models/DailyMission';
import { StudentProfile } from '../models/StudentProfile';
import { Mentor } from '../models/Mentorship';
import { aiService } from '../services/aiService';
import { supabase, isSupabaseConfigured } from '../config/supabase';

const router = Router();

// Submit student or mentor onboarding data
router.post('/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const {
      role = 'student',
      fieldOfInterest,
      goal,
      name,
      college,
      degree,
      year,
      currentLevel,
      availableTime,
      desiredOutcome,
      targetDate,
      existingSkills,
      preferredLearningStyle,
      mentorOrganization,
      mentorExperienceYears,
      mentorLinkedin,
      mentorBio,
      mentorExpertise,
    } = req.body;

    const selectedGoal = fieldOfInterest || goal || 'Web Development';
    const chosenRole = role === 'mentor' ? 'mentor' : 'student';
    const verificationStatus = chosenRole === 'mentor' ? 'pending' : 'approved';

    const isMongoReady = mongoose.connection.readyState === 1;
    let onboardingRecord: any = { status: 'completed', goal: selectedGoal };
    let roadmap: any = { _id: `rm-${Date.now()}` };
    let mission: any = { _id: `mission-${Date.now()}` };

    if (isMongoReady && user._id) {
      try {
        onboardingRecord = await Onboarding.create({
          userId: user._id,
          goal: selectedGoal,
          currentLevel: currentLevel || (chosenRole === 'mentor' ? 'Advanced' : 'Complete Beginner'),
          availableTime: availableTime || '2 hours/day',
          desiredOutcome: desiredOutcome || (chosenRole === 'mentor' ? 'Guide students & review code' : 'Build projects'),
          targetDate: targetDate || '90 days',
          existingSkills: existingSkills || [],
          preferredLearningStyle: preferredLearningStyle || 'Hands-on Building',
          status: 'completed',
        });
        await Roadmap.deleteMany({ userId: user._id });
        await DailyMission.deleteMany({ userId: user._id });
      } catch (e) {}
    }

    // Generate tailored Roadmap via AIService
    const generatedRoadmapData = await aiService.generateRoadmap({
      goal: selectedGoal,
      currentLevel: currentLevel || (chosenRole === 'mentor' ? 'Advanced' : 'Complete Beginner'),
      availableTime: availableTime || '2 hours/day',
      desiredOutcome: desiredOutcome || 'Build projects',
      targetDate: targetDate || '90 days',
      existingSkills: existingSkills || [],
    });

    if (isMongoReady && user._id) {
      try {
        roadmap = await Roadmap.create({
          ...generatedRoadmapData,
          userId: user._id,
        });
      } catch (e) {}
    } else {
      roadmap = { ...generatedRoadmapData, _id: `rm-${Date.now()}` };
    }

    // Generate initial Daily Mission
    const missionData = await aiService.generateDailyMission(1, selectedGoal);
    if (isMongoReady && user._id) {
      try {
        mission = await DailyMission.create({
          userId: user._id,
          dayNumber: 1,
          trackTitle: selectedGoal,
          dateString: new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
          quote: missionData.quote,
          tasks: missionData.tasks,
          completedTasksCount: 0,
          isAllCompleted: false,
        });
      } catch (e) {}
    } else {
      mission = {
        _id: `mission-${Date.now()}`,
        dayNumber: 1,
        trackTitle: selectedGoal,
        dateString: new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }),
        quote: missionData.quote,
        tasks: missionData.tasks,
        completedTasksCount: 0,
        isAllCompleted: false,
      };
    }

    // Update user record in local MongoDB
    if (name && name.trim()) user.name = name.trim();
    const isExistingPrivileged = user.role === 'super_admin' || user.role === 'admin';
    const finalRole = isExistingPrivileged ? user.role : chosenRole;
    user.role = finalRole;
    if (chosenRole === 'student') {
      user.college = college ? college.trim() : (user.college || '');
      user.degree = degree ? degree.trim() : (user.degree || '');
      user.year = year ? year.trim() : (user.year || '');
    } else {
      user.college = '';
      user.degree = '';
      user.year = '';
    }
    user.targetGoal = selectedGoal;
    user.fieldOfInterest = selectedGoal;
    user.verificationStatus = verificationStatus;
    user.isOnboarded = true;

    if (chosenRole === 'mentor') {
      user.mentorOrganization = mentorOrganization ? mentorOrganization.trim() : (user.mentorOrganization || '');
      user.mentorExperienceYears = Number(mentorExperienceYears) || 0;
      user.mentorLinkedin = mentorLinkedin || '';
      user.mentorExpertise = Array.isArray(mentorExpertise) && mentorExpertise.length > 0 ? mentorExpertise : [selectedGoal];
      if (mentorBio) user.bio = mentorBio;

      // Register or update mentor listing in Mentors collection
      try {
        await Mentor.findOneAndUpdate(
          { name: user.name },
          {
            name: user.name,
            title: `${selectedGoal} Specialist & Mentor`,
            company: mentorOrganization ? mentorOrganization.trim() : 'Industry Expert',
            avatar: user.avatar || '',
            rating: 5.0,
            reviewsCount: 0,
            bio: mentorBio || user.bio || `Specialized mentor in ${selectedGoal} with ${user.mentorExperienceYears}+ years experience.`,
            hourlyRate: 'Free for Students',
            topics: user.mentorExpertise,
            availability: ['Mon, Wed, Fri (6:00 PM - 8:00 PM)', 'Weekends'],
            isAvailableToday: true,
            domain: selectedGoal,
          },
          { upsert: true, new: true }
        );
      } catch (mErr) {
        console.warn('Could not upsert mentor listing:', mErr);
      }
    }

    if (isMongoReady && typeof (user as any).save === 'function') {
      try {
        await (user as any).save();
      } catch (e) {}
    }

    if (isMongoReady && user._id) {
      try {
        await StudentProfile.findOneAndUpdate(
          { userId: user._id },
          {
            targetGoal: selectedGoal,
            activeRoadmapId: roadmap._id,
            progressPercent: chosenRole === 'mentor' ? 100 : 0,
            skillsCompleted: chosenRole === 'mentor' ? 10 : 0,
            streakDays: 0,
          },
          { upsert: true }
        );
      } catch (e) {}
    }

    // Sync to Supabase profiles & mentors table
    try {
      if (isSupabaseConfigured() && supabase) {
        const targetId = user.id || user._id;
        const profilePayload = {
          full_name: user.name,
          role: finalRole,
          target_goal: selectedGoal,
          field_of_interest: selectedGoal,
          college_name: user.college,
          degree: user.degree,
          year_of_study: user.year,
          current_level: currentLevel,
          available_time: availableTime,
          desired_outcome: desiredOutcome,
          verification_status: verificationStatus,
          mentor_organization: user.mentorOrganization,
          mentor_experience_years: user.mentorExperienceYears,
          mentor_linkedin: user.mentorLinkedin,
          is_onboarded: true,
        };

        if (targetId) {
          await supabase.from('profiles').update(profilePayload).eq('id', targetId);
        }
        if (user.email) {
          await supabase.from('profiles').update(profilePayload).eq('email', user.email.toLowerCase());
        }

        if (chosenRole === 'mentor') {
          const { data: existingMentor } = await supabase.from('mentors').select('id').eq('name', user.name).maybeSingle();
          const mentorPayload = {
            name: user.name,
            title: `${selectedGoal} Specialist & Mentor`,
            company: user.mentorOrganization || 'Industry Expert',
            avatar: user.avatar || '/avatars/default.webp',
            rating: 5.0,
            bio: user.bio || `Specialized mentor in ${selectedGoal}.`,
            hourly_rate_inr: 0,
            topics: Array.isArray(user.mentorExpertise) && user.mentorExpertise.length > 0 ? user.mentorExpertise : [selectedGoal],
            available_days: ['Monday', 'Wednesday', 'Friday', 'Saturday'],
            domain: selectedGoal,
          };
          if (existingMentor) {
            await supabase.from('mentors').update(mentorPayload).eq('id', existingMentor.id);
          } else {
            await supabase.from('mentors').insert(mentorPayload);
          }
        }
      }
    } catch (e: any) {
      console.warn('Could not sync onboarding to Supabase:', e.message);
    }

    res.status(201).json({
      success: true,
      message: chosenRole === 'mentor'
        ? 'Mentor application submitted for advance verification. Welcome aboard!'
        : 'Onboarding completed and personalized curriculum generated!',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        college: user.college,
        degree: user.degree,
        year: user.year,
        avatar: user.avatar,
        targetGoal: user.targetGoal,
        fieldOfInterest: user.fieldOfInterest,
        verificationStatus: user.verificationStatus,
        isOnboarded: user.isOnboarded,
      },
      onboarding: onboardingRecord,
      roadmapId: roadmap._id,
      missionId: mission._id,
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to complete onboarding: ' + err.message });
  }
});

// "Not Sure Yet" Assessment Evaluation (public diagnostic with lightweight per-IP rate limit)
const assessmentHits = new Map<string, { count: number; resetAt: number }>();
router.post('/not-sure-assessment', async (req, res) => {
  try {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = assessmentHits.get(ip);
    if (!bucket || now > bucket.resetAt) {
      assessmentHits.set(ip, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 20) {
      return res.status(429).json({ message: 'Too many assessment requests. Please wait a minute.' });
    } else {
      bucket.count += 1;
    }
    const { interests, currentSkills, comfortLevel, preferredWork, timeAvailability } = req.body || {};
    const result = await aiService.evaluateNotSurePath({
      interests: Array.isArray(interests) ? interests.slice(0, 12).map(String) : [],
      currentSkills: Array.isArray(currentSkills) ? currentSkills.slice(0, 20).map(String) : [],
      comfortLevel: typeof comfortLevel === 'string' ? comfortLevel.slice(0, 40) : 'Beginner',
      preferredWork: typeof preferredWork === 'string' ? preferredWork.slice(0, 60) : 'Visual & Interactive',
      timeAvailability: typeof timeAvailability === 'string' ? timeAvailability.slice(0, 40) : '2 hours/day',
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
