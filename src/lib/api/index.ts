export * from './client';
export * from './auth';
export * from './employee';
export * from './skills';
export * from './twin';
export * from './gamification';
export * from './learning';
export * from './career';
export * from './knowledge';
export * from './organization';
export * from './succession';

import { authAPI } from './auth';
import { employeeAPI } from './employee';
import { skillsAPI } from './skills';
import { twinAPI } from './twin';
import { gamificationAPI } from './gamification';
import { learningAPI, learningRecommendationAPI } from './learning';
import { careerAPI, careerCoachAPI } from './career';
import { knowledgeAPI } from './knowledge';
import { organizationAPI, teamBuilderAPI, departmentsAPI, workforceAPI } from './organization';
import { successionAPI, transferAPI } from './succession';

export default {
  auth: authAPI,
  employees: employeeAPI,
  skills: skillsAPI,
  twin: twinAPI,
  gamification: gamificationAPI,
  learning: learningAPI,
  learningRecommendation: learningRecommendationAPI,
  career: careerAPI,
  careerCoach: careerCoachAPI,
  organization: organizationAPI,
  teamBuilder: teamBuilderAPI,
  departments: departmentsAPI,
  knowledge: knowledgeAPI,
  workforce: workforceAPI,
  succession: successionAPI,
  transfer: transferAPI,
};

