import catalog from './catalog.json';

export { catalog };
export const categoryName = (key) => catalog.categories.find((c) => c.key === key)?.name || 'Everything Else';

export const ago = (date) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(date)) / 60000));
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins} mins ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  return day(date);
};
export const day = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const month = (date) => new Date(date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
