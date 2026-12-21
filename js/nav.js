// Hash routes: #/today, #/note/<id>, #/graph, #/flow, #/tasks, #/timeline
export const go = (path) => {
  if (location.hash !== `#${path}`) location.hash = path;
};
export const openNote = (id, query) => {
  sessionStorage.setItem('ms.find', query || '');
  go(`/note/${id}`);
};
export function currentRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  return { view: parts[0] || 'today', id: parts[1] ? decodeURIComponent(parts[1]) : null };
}
