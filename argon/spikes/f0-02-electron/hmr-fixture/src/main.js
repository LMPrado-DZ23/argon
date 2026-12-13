export const label = "ARGON-HMR-V2";

export function render() {
  document.querySelector("#app").textContent = label;
}

render();

if (import.meta.hot) {
  import.meta.hot.accept((updated) => updated?.render());
}
