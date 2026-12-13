// Every request from both lists once per _id, newest first; _id breaks createdAt ties so the order is stable.
export function mergeRequests(a, b) {
  const byId = new Map([...a, ...b].map((request) => [request._id, request]));
  return [...byId.values()].sort(
    (x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt) || (y._id > x._id ? 1 : -1),
  );
}
