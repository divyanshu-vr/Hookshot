// No accounts, so "your bins" is the list of bins opened in this browser, most recent first.
const KEY = 'hookshot:bins';

export function loadBins() {
  try {
    const bins = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(bins) ? bins : [];
  } catch {
    return [];
  }
}

export function rememberBin(bin) {
  const others = loadBins().filter((b) => b.id !== bin._id);
  localStorage.setItem(KEY, JSON.stringify([{ id: bin._id, name: bin.name }, ...others]));
}

export function forgetBin(id) {
  localStorage.setItem(KEY, JSON.stringify(loadBins().filter((b) => b.id !== id)));
}
