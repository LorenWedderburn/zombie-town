// Builds the settings sliders and keeps P in sync.
import { P, SL } from "../settings.js";

document.getElementById("sliders").innerHTML = SL.map(
  ([k, l, a, b, s]) =>
    `<div class="sl"><label for="r_${k}">${l}<output id="o_${k}"></output></label><input type="range" id="r_${k}" min="${a}" max="${b}" step="${s}" value="${P[k]}"></div>`,
).join("");
for (const [k, , , , , f] of SL) {
  const r = document.getElementById("r_" + k),
    o = document.getElementById("o_" + k);
  const u = () => {
    P[k] = +r.value;
    o.textContent = f(r.value);
  };
  r.addEventListener("input", u);
  u();
}
