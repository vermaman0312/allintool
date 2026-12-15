/** localStorage key holding "light" | "dark" (absent = follow the OS). */
export const THEME_STORAGE_KEY = "theme";

/** Runs in <head> before first paint so a saved theme never flashes. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
