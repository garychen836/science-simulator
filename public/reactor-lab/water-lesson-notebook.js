// Keep the original notebook keys so prior lesson work and new intro answers
// belong to the same student and device in this browser.
export async function openLessonNotebook(device) {
  const message = document.getElementById("lesson-storage");
  let store;
  let prefix;
  try {
    prefix = "reactor-lessons/v1/guest/" + device + "/";
    store = window.sessionStorage;
    message.textContent = "Lesson work is saved in this browser tab for this visit.";
  } catch {
    message.textContent = "Lesson work is available for this visit. Browser saving is unavailable.";
  }
  const temporary = new Map();
  return {
    scope: prefix ?? "visit/" + device,
    isTemporary(key) { return temporary.has(key); },
    read(key) {
      if (temporary.has(key)) return temporary.get(key);
      try { return JSON.parse(store?.getItem(prefix + key) ?? "null"); }
      catch { return null; }
    },
    write(key, value) {
      try {
        if (!store) { temporary.set(key, value); return; }
        store.setItem(prefix + key, JSON.stringify(value));
        temporary.delete(key);
      } catch {
        temporary.set(key, value);
        message.textContent = "Browser saving is unavailable. Your work is available for this visit.";
      }
    },
    onExternalChange(key, refresh) {
      if (!store) return;
      window.addEventListener("storage", event => {
        if (event.storageArea === store && (event.key === prefix + key || event.key === null)) {
          temporary.delete(key);
          refresh();
        }
      });
      window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
    }
  };
}
