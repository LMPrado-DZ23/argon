export const label = "ARGON-HMR-V1";

export function render() {
  document.querySelector("#app").textContent = label;
}

render();

if (import.meta.hot) {
  import.meta.hot.accept((updated) => updated?.render());
}
