export interface TeamMemberProfile {
  name: string;
  initials: string;
  role: string | null;
  bio: string;
  githubUrl: string | null;
  linkedinUrl: string | null;
}

export const ORIGINAL_V1_REPO_URL = 'https://github.com/devhemanthac-commits/cleanloop';

// CleanLoop 2.0 lives on branch `v2` while `main` preserves CleanLoop v1 untouched.
export const CLEANLOOP_V2_REPO_URL: string | null =
  'https://github.com/devhemanthac-commits/cleanloop/tree/v2';

/**
 * Team member profiles are strictly factual without invented roles, qualifications,
 * fabricated profile URLs, or synthetic portrait photos.
 */
export const TEAM_MEMBERS: readonly TeamMemberProfile[] = [
  {
    name: 'Hemanth Kumar M',
    initials: 'HK',
    role: null,
    bio: 'CleanLoop contributor focused on building practical civic and NSS environmental workflows.',
    githubUrl: null,
    linkedinUrl: null,
  },
  {
    name: 'Prajwal Varma',
    initials: 'PV',
    role: null,
    bio: 'CleanLoop contributor supporting community waste coordination and student engagement.',
    githubUrl: null,
    linkedinUrl: null,
  },
  {
    name: 'Moksh R Jain',
    initials: 'MJ',
    role: null,
    bio: 'CleanLoop contributor helping shape accessible community reporting and field workflows.',
    githubUrl: null,
    linkedinUrl: null,
  },
  {
    name: 'Keshav B M',
    initials: 'KB',
    role: null,
    bio: 'CleanLoop contributor focused on reliable implementation and community cleanliness initiatives.',
    githubUrl: null,
    linkedinUrl: null,
  },
  {
    name: 'Mir Taher Ali Baquri',
    initials: 'MT',
    role: null,
    bio: 'CleanLoop contributor supporting NSS unit collaboration and sustainable innovation tracking.',
    githubUrl: null,
    linkedinUrl: null,
  },
];
