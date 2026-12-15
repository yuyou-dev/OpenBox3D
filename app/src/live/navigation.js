// One browser entry per project, never per slider, selection or camera step.
const keyOf = ({id, example}) => example ? 'example:' + example : id ? 'project:' + id : '';
export function readRoute(url) {
  const q = url.searchParams;
  const id = q.get('project') || '';
  return {id, example:id ? '' : q.get('example') || '', view:q.get('view')};
}

export function rememberPage(route, replace = false) {
  const url = new URL(location.href);
  const {id, example, view} = route;
  const previous = history.state;
  const state = {openbox3d:keyOf(route), id:id || ''};
  for (const field of ['project','example','view']) url.searchParams.delete(field);
  if (example) url.searchParams.set('example',example);
  else if (id) url.searchParams.set('project',id);
  if (view && (id || example)) url.searchParams.set('view',view);
  // The first saved copy supersedes this tab's preview of the template.
  const promote = id && previous?.id === id;
  if (!replace && !promote && previous?.openbox3d != null && previous.openbox3d !== state.openbox3d) {
    history.pushState(state,'',url);
  } else history.replaceState(state,'',url);
}

export function followHistory() {
  let sequence = 0, current, navigating = false;
  async function navigate() {
    if (!current) return;
    const number = ++sequence;
    const target = readRoute(new URL(location.href));
    const {route,save,open,preview,home,cancel} = current;
    cancel();
    navigating = keyOf(target) !== keyOf(route);
    if (!navigating) return;
    try {
      if (!route.id || await save()) {
        if (number !== sequence) return;
        if (!target.id && !target.example) { home(); return; }
        if (target.id ? await open(target.id,target.view) : await preview(target.example,target.view)) return;
      }
      // Restore the current address if a conflict prevents leaving the editor.
      if (number === sequence) rememberPage(current.route,true);
    } finally {
      if (number === sequence) navigating = false;
    }
  }
  window.addEventListener('popstate',navigate);
  return {
    update(value) {
      current = value;
      // Saving before a Back action can promote a template into a project.
      // It must not create a new history entry in the middle of navigation.
      if (!navigating) rememberPage(current.route);
    },
    disconnect() {
      sequence++;
      window.removeEventListener('popstate',navigate);
    }
  };
}
