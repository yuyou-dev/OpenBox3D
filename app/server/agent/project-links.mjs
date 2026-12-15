export function projectLinks(origin, id) {
  const url = `${origin}/?project=${encodeURIComponent(id)}`;
  return {openUrl: url + '&view=design', reviewUrl: url + '&view=review'};
}
