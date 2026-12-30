// The menu belongs to the Foundry scene controls. A manual popover prevents
// the toolbar's scrolling container from clipping it on short screens.
export const TOOL = "kartenstempel";
export const LABEL = "Stamping";
const MENU = TOOL + "-menu";
export function drawingGroup(controls) {
  return controls?.drawings ?? controls?.drawing;
}

export function paletteRoot() {
  return ui.controls?.element ?? document.getElementById("scene-controls");
}

export function stampButton(host) {
  const match = host?.querySelector('[data-tool="kartenstempel"], button[name="kartenstempel"], .kartenstempel-trigger');
  return match?.closest("button") ?? match?.querySelector("button") ?? match;
}

export function menuContent() {
  const el=document.createElement("section");
  el.id=MENU;
  el.setAttribute("role","group");
  el.setAttribute("aria-label",LABEL);
  el.innerHTML=`
    <div class="ks-heading"><strong><i class="fa-solid fa-stamp" aria-hidden="true"></i> Stamping</strong>
      <button data-id="exit" title="Schließen (Esc)" aria-label="Schließen"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="ks-pair" data-phase="select">
      <button data-id="rect"><i class="fa-regular fa-square"></i> Rechteck</button>
      <button data-id="free"><i class="fa-solid fa-lasso"></i> Lasso</button>
    </div>
    <button data-id="polygon" title="Eckpunkte einzeln anklicken"><i class="fa-solid fa-draw-polygon"></i> Polygon · Eckpunkte</button>
    <div class="ks-pair" data-phase="polygon" hidden>
      <button data-id="undo" title="Letzten Punkt entfernen (Rechtsklick oder Rücktaste)"><i class="fa-solid fa-rotate-left"></i> Zurück</button>
      <button data-id="finish" title="Form schließen (Enter)"><i class="fa-solid fa-check"></i> Fertig</button>
    </div>
    <button data-id="soft">Weicher Rand</button>
    <button data-id="source" title="Bildquelle wechseln"></button>
    <button data-id="last"><i class="fa-solid fa-rotate-left"></i> Letzter Stempel</button>
    <div class="ks-size" data-phase="place">
      <button data-id="minus" aria-label="Verkleinern">−</button>
      <button data-id="scale" title="Originalgröße">100 %</button>
      <button data-id="plus" aria-label="Vergrößern">+</button>
    </div>
    <button data-id="again"><i class="fa-solid fa-crop-simple"></i> Neu markieren</button>
    <span role="status" aria-live="polite"></span>`;
  // Keep nested button clicks away from Foundry's delegated tool actions.
  el.addEventListener("click",event=>event.stopPropagation());
  return el;
}

export function positionMenu(menu,button) {
  if (!menu.isConnected || !button?.isConnected) return;
  const r=button.getBoundingClientRect();
  const gap=8, width=menu.offsetWidth, height=menu.offsetHeight;
  const right=r.right+gap;
  const x=right+width<=innerWidth-gap ? right : r.left-width-gap;
  menu.style.left=Math.max(gap,Math.min(x,innerWidth-width-gap))+"px";
  menu.style.top=Math.max(gap,Math.min(r.top,innerHeight-height-gap))+"px";
}

export class StampMenu {
  constructor() {
    this.element=menuContent();
  }
  mount(host,button) {
    if (!host || !button) return false;
    const menu=this.element;
    if (this.button!==button) this.unmark();
    this.button=button;
    button.setAttribute("aria-expanded","true");
    button.setAttribute("aria-controls",MENU);
    if (menu.parentElement!==host) host.append(menu);
    if (typeof menu.showPopover==="function" && menu.isConnected && !menu.matches(":popover-open")) {
      try {
        menu.setAttribute("popover","manual");
        menu.showPopover();
      } catch {
        menu.removeAttribute("popover");
      }
    }
    this.position();
    return true;
  }
  position() {positionMenu(this.element,this.button);}
  unmark() {
    this.button?.removeAttribute("aria-expanded");
    this.button?.removeAttribute("aria-controls");
  }
  remove() {
    this.unmark();
    this.element.remove();
  }
}
