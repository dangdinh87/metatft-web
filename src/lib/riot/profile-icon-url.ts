/**
 * Riot profile icon art by id, through the site's own proxy (worker: /api/img/profile-icon/:id.jpg),
 * which keeps each icon at the edge for a year instead of hot-linking CommunityDragon on every view.
 */
export const profileIconUrl = (id: number): string => `/api/img/profile-icon/${id}.jpg`;
