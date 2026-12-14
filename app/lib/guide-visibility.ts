// Which guides are public content and which are staff-only.
// Kept free of the guide text itself (guides.ts imports a JSON file) so the sitemap
// and the tests can ask this question without loading every guide.
export const guideSlugs: Record<string, string> = {
  manager: 'GymEG_Club_Manager_AR_EN.pdf',
  members: 'GymEG_Members_Mobile_AR_EN.pdf',
  employees: 'GymEG_Employees_AR_EN.pdf',
  windows: 'GymEG_Windows_Desktop_AR_EN.pdf',
  'platform-owner': 'GymEG_Platform_Owner_AR_EN.pdf',
  support: 'GymEG_Support_Mobile_AR_EN.pdf',
};
export const privateGuides = new Set(['platform-owner', 'support']);
export const publicGuideSlugs = Object.keys(guideSlugs).filter((slug) => !privateGuides.has(slug));
