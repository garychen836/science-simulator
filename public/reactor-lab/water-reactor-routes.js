export function parseReactorPath() {
  const params = new URLSearchParams(window.location.search);
  const device = params.get("device") === "cytiva" ? "cytiva" : "distek";
  const lessonId = params.get("lesson") || "";
  return {device, inLessons: params.get("view") === "lessons" || Boolean(lessonId), lessonId};
}
export function reactorPath(device, inLessons = false, lessonId = "") {
  const params = new URLSearchParams({device});
  if (inLessons) params.set("view", "lessons");
  if (lessonId) params.set("lesson", lessonId);
  return "/reactor-lab/water-manufacturing.html?" + params;
}
