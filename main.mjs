import {askName} from "./naming.mjs";
import {closes, paintPolygon} from "./polygon.mjs";
import {crop, placement} from "./crop.mjs";
import {upload, asTile} from "./storage.mjs";
import {TOOL, LABEL, StampMenu, drawingGroup, paletteRoot, stampButton} from "./palette.mjs";

let active, last, recentTile;
let drawingName="drawings";

Hooks.once("init", () => {
  game.keybindings.register(TOOL,"start",{
    name:"Asset Stamp öffnen", restricted:true,
    editable:[{key:"KeyK",modifiers:["Shift"]}],
    onDown:() => {void shortcut(); return true;}
  });
});
Hooks.on("getSceneControlButtons", controls => {
  const group=drawingGroup(controls);
  if (!group || !game.user?.isGM) return;
  drawingName=group.name ?? (controls.drawings ? "drawings" : "drawing");
  const tools=group.tools ??= {};
  const order=Object.values(tools).reduce((max,t)=>Math.max(max,t.order ?? 0),-1)+1;
  tools[TOOL]={
    name:TOOL, title:LABEL, icon:"fa-solid fa-stamp asset-stamp-trigger",
    order, button:true, visible:true, onChange:event=>toggle(event)
  };
});
Hooks.on("controlTile",(tile,controlled)=>{
  if (controlled && game.user?.isGM) recentTile=tile;
});
Hooks.on("canvasTearDown", () => {active?.close();recentTile=null;});
Hooks.on("canvasPan", () => active?.repaint());
Hooks.on("renderSceneControls", () => {
  const session=active;
  if (!session) return;
  requestAnimationFrame(()=>{
    if (active!==session) return;
    const host=paletteRoot();
    if ((ui.controls.control?.name && ui.controls.control.name!==drawingName) ||
        !session.menu.mount(host,stampButton(host))) session.close();
  });
});

function rememberTile() {
  const selected=canvas.tiles?.controlled ?? [];
  if (selected.length===1) recentTile=selected[0];
  else if (selected.length>1) recentTile=null;
  if (recentTile && (recentTile.destroyed ||
      (recentTile.document?.parent && recentTile.document.parent!==canvas.scene))) recentTile=null;
  return recentTile;
}

async function shortcut() {
  if (!game.user.isGM) return;
  if (active) return active.close();
  if (!canvas.ready || !canvas.scene) return ui.notifications.warn("Öffne zuerst eine Szene.");
  rememberTile();
  try {
    if (ui.controls.control?.name!==drawingName)
      await ui.controls.activate({control:drawingName});
    if (!active && ui.controls.control?.name===drawingName) toggle();
  } catch (error) {
    console.error("Asset Stamp",error);
    ui.notifications.warn("Öffne Asset Stamp über die Zeichenwerkzeuge.");
  }
}

function toggle(event) {
  if (!game.user.isGM) return;
  if (active) return active.close();
  if (!canvas.ready || !canvas.scene) return ui.notifications.warn("Öffne zuerst eine Szene.");
  if (Number(game.release.generation) >= 14 && !canvas.level?.id)
    return ui.notifications.warn("Warte, bis Foundry die Szenenebene geladen hat.");
  const host=paletteRoot();
  const button=stampButton(host) ?? event?.target?.closest?.("button");
  const board=canvas.app?.canvas ?? canvas.app?.view ?? document.getElementById("board");
  if (!button || !host || !board) return ui.notifications.warn("Asset Stamp ist in den Zeichenwerkzeugen noch nicht bereit.");
  active = new Session();
  try {active.open(host,button,board);}
  catch (error) {
    active?.close();
    console.error("Asset Stamp",error);
    ui.notifications.warn("Asset Stamp konnte nicht geöffnet werden.");
  }
}

class Session {
  constructor() {
    this.scene = canvas.scene;
    this.level = Number(game.release.generation) >= 14 ? canvas.level : null;
    this.tile=rememberTile();
    this.useTile = !!this.tile && !canvas.primary.backgroundSource;
    this.events = new AbortController();
    this.scale = 1;
    this.mode = "rect";
    this.soft = this.busy = false;
  }
  isCurrent() {
    return active===this && game.user.isGM && canvas.ready && canvas.scene===this.scene &&
      (!this.level || this.level.id===canvas.level?.id);
  }
  open(host,button,board) {
    this.board=board;
    this.oldCursor=board.style.cursor;
    const menu=this.menu=new StampMenu();
    const root=menu.element;
    this.screen=document.createElement("canvas");
    this.screen.id="asset-stamp-preview";
    this.screen.setAttribute("aria-hidden","true");
    document.body.append(this.screen);
    this.message=root.querySelector("[role=status]");
    this.buttons=Object.fromEntries([...root.querySelectorAll("button")].map(b=>[b.dataset.id,b]));
    menu.mount(host,button);
    const actions = {
      source:()=>{this.useTile=!this.useTile;},
      rect:()=>this.selectMode("rect"), free:()=>this.selectMode("free"),
      polygon:()=>this.selectMode("polygon"),
      undo:()=>this.undoPoint(), finish:()=>this.complete(),
      soft:()=>{this.soft=!this.soft;},
      last:()=>{this.points=null; this.clip=last; this.scale=1;},
      again:()=>{this.clip=null; this.scale=1;},
      minus:()=>this.resize(-1), plus:()=>this.resize(1), scale:()=>{this.scale=1;},
      exit:()=>this.close()
    };
    for (const [k,b] of Object.entries(this.buttons)) {
      b.type="button";
      b.onclick=()=>{
        if (this.busy && k!=="exit") return;
        b.blur();
        actions[k]();
        if (k!=="finish") this.refresh();
      };
    }
    const listen = (el,type,fn) => el.addEventListener(type,fn,{signal:this.events.signal, capture:true, passive:false});
    listen(window,"resize",()=>{this.menu.position();this.repaint();});
    listen(window,"scroll",()=>this.menu.position());
    listen(window,"click",e=>{
      const target=e.target;
      if (root.contains(target) || this.menu.button.contains(target)) return;
      if (paletteRoot()?.contains(target)) this.close();
    });
    listen(window,"keydown",e=>{
      if (e.target?.closest?.("#asset-stamp-name")) return;
      if (e.key==="Escape") {e.preventDefault(); e.stopImmediatePropagation(); this.close();return;}
      if (e.target?.closest?.("input,textarea,select,[contenteditable=true]")) return;
      if (!this.busy && this.mode==="polygon" && !this.clip) {
        const undo=e.key==="Backspace" || ((e.ctrlKey || e.metaKey) && e.code==="KeyZ" && !e.shiftKey);
        const finish=e.key==="Enter" && !e.target?.closest?.("button");
        if (undo || finish) {
          e.preventDefault();e.stopImmediatePropagation();
          if (!e.repeat) {
            if (undo) {this.undoPoint();this.refresh();}
            else this.complete();
          }
          return;
        }
      }
      if (e.key==="Delete" || e.key==="Backspace" ||
          (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length===1 && e.key!==" " && !(e.shiftKey && e.code==="KeyK"))) {
        e.preventDefault(); e.stopImmediatePropagation();
      }
    });
    // Restrict gesture interception to the game board. All other Foundry
    // controls, including switching tools and closing the menu, stay usable.
    const onBoard=(type,fn)=>listen(window,type,e=>{
      if (e.target!==board) return;
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
      fn(e);
    });
    onBoard("contextmenu",()=>{});
    onBoard("dblclick",()=>{});
    onBoard("wheel",e=>{
      if (!this.busy && this.clip && e.deltaY) {this.resize(-Math.sign(e.deltaY)); this.refresh();}
    });
    onBoard("pointerdown",e=>{
      if (this.busy || !e.isPrimary || this.drag!=null) return;
      if (!this.isCurrent()) return this.close();
      if (e.button===2) {
        if (this.clip) this.clip=null;
        else if (this.mode==="polygon") this.undoPoint();
        this.refresh();
        return;
      }
      if (e.button!==0) return;
      e.preventDefault();
      this.cursor = this.location(e);
      if (this.clip) return void this.place(e.shiftKey);
      if (this.mode==="polygon") {
        const vertices=(this.points ??= []);
        const client=p=>canvas.clientCoordinatesFromCanvas(p);
        const here=client(this.cursor);
        if (closes(vertices.map(client),here)) return this.complete();
        if (vertices.length) {
          const prev=client(vertices.at(-1));
          if (Math.hypot(here.x-prev.x,here.y-prev.y)<1) return;
        }
        vertices.push(this.cursor);
        this.refresh();
        return;
      }
      this.drag=e.pointerId;
      board.setPointerCapture(e.pointerId);
      this.points=[this.cursor];
      this.refresh();
    });
    onBoard("pointermove",e=>{
      if (!e.isPrimary || this.busy) return;
      this.cursor=this.location(e);
      if (this.drag===e.pointerId) {
        if (this.mode==="rect") this.points[1]=this.cursor;
        else this.points.push(this.cursor);
      }
      if (this.clip || this.points) this.repaint();
    });
    onBoard("pointerup",e=>{
      if (this.drag!==e.pointerId || e.button!==0) return;
      if (!this.isCurrent()) return this.close();
      this.drag=null;
      this.cursor=this.location(e);
      if (this.mode==="free") this.points.push(this.cursor);
      else this.points[1]=this.cursor;
      this.complete();
    });
    onBoard("pointercancel",e=>{
      if (this.drag===e.pointerId) {this.drag=null;this.points=null;this.refresh();}
    });
    onBoard("lostpointercapture",e=>{
      if (e.pointerId===this.drag) {this.drag=null;this.points=null;this.refresh();}
    });
    this.refresh();
  }
  selectMode(mode) {
    if (this.mode!==mode) this.points=null;
    this.mode=mode;
  }
  undoPoint() {
    this.points?.pop();
    if (!this.points?.length) this.points=null;
  }
  complete() {
    if (!this.isCurrent()) return this.close();
    const points=this.points ?? [];
    const polygon=this.mode==="polygon";
    if (polygon && points.length<3) return this.refresh("Bitte mindestens drei Eckpunkte setzen.");
    if (!polygon) this.points=null;
    try {
      this.clip=crop(this.source(),points,this.mode!=="rect",this.soft);
      this.points=null;
      this.scale=1;
      this.refresh();
    } catch (error) {
      this.refresh(error.name==="SecurityError" ? "Der Browser sperrt die Bilddaten. Verwende eine lokal in Foundry gespeicherte Karte." : error.message);
    }
  }
  location(event) {
    return canvas.canvasCoordinatesFromClient({x:event.clientX,y:event.clientY});
  }
  source() {
    const mesh=this.useTile ? this.tile.mesh : canvas.primary.background;
    const src=mesh?.sourceElement ?? (this.useTile ? null : canvas.primary.backgroundSource)
      ?? mesh?.texture?.baseTexture?.resource?.source;
    return {mesh,src,stage:canvas.stage};
  }
  resize(step) {this.scale=Math.min(4,Math.max(0.1,Math.round(this.scale*10+step)/10));}
  refresh(error) {
    if (active!==this) return;
    const b=this.buttons, preview=!!this.clip;
    for (const button of Object.values(b)) button.disabled=this.busy;
    for (const k of ["rect","free","polygon","soft","source"]) b[k].hidden=preview;
    for (const k of ["again","minus","plus","scale"]) b[k].hidden=!preview;
    this.menu.element.querySelector('[data-phase="select"]').hidden=preview;
    this.menu.element.querySelector('[data-phase="place"]').hidden=!preview;
    const polygon=this.mode==="polygon" && !preview;
    const count=this.points?.length ?? 0;
    this.menu.element.querySelector('[data-phase="polygon"]').hidden=!polygon;
    b.undo.disabled=!count || this.busy;
    b.finish.disabled=count<3 || this.busy;
    b.exit.disabled=false;
    b.last.hidden=preview || !last;
    b.source.disabled=this.busy || !this.tile;
    b.source.textContent=this.useTile?"Quelle · Letzte Kachel":"Quelle · Hintergrund";
    b.source.title=this.tile?"Zwischen Hintergrund und zuletzt gewählter Kachel wechseln":"Für eine andere Quelle vorab genau eine Kachel auswählen";
    for (const mode of ["rect","free","polygon"]) b[mode].setAttribute("aria-pressed",String(this.mode===mode));
    b.soft.setAttribute("aria-pressed",String(this.soft));
    b.scale.textContent=Math.round(this.scale*100)+" %";
    this.message.classList.toggle("fail",!!error);
    this.message.textContent=error || (this.busy ? "Kachel wird angelegt …" :
      preview ? (this.clip.path ? "Klick platziert" : "Klick zum Benennen und Platzieren") + " · Umschalt + Klick für weitere Kopien · Mausrad skaliert · Esc schließt" :
      polygon ? (count===0 ? "Klicke die Ecken der Reihe nach an." :
        count<3 ? (count===1 ? "1 Punkt" : "2 Punkte")+" · Weitere Ecken anklicken. Rechtsklick nimmt eine Ecke zurück." :
        count+" Punkte · Startpunkt oder Enter schließt die Form. Rechtsklick nimmt eine Ecke zurück.") :
      this.mode==="free" ? "Um den Gegenstand ziehen und loslassen · Esc schließt" :
        "Rahmen um den Bildausschnitt ziehen und loslassen · Esc schließt");
    this.board.style.cursor=this.busy?"wait":"crosshair";
    this.menu.position();
    this.repaint();
  }
  repaint() {
    const c=this.screen;
    if (!c || active!==this || !canvas.ready) return;
    if (c.width!==innerWidth) c.width=innerWidth;
    if (c.height!==innerHeight) c.height=innerHeight;
    const g=c.getContext("2d");
    g.clearRect(0,0,c.width,c.height);
    const client=p=>canvas.clientCoordinatesFromCanvas(p);
    if (this.clip && this.cursor) {
      const r=placement(this.clip,this.cursor,this.scale);
      const p=client(r), q=client({x:r.x+r.width,y:r.y+r.height});
      g.drawImage(this.clip.img,p.x,p.y,q.x-p.x,q.y-p.y);
      return;
    }
    if (!this.points?.length) return;
    if (this.mode==="polygon")
      return paintPolygon(g,this.points.map(client),this.cursor && client(this.cursor));
    const first=client(this.points[0]), end=client(this.points.at(-1));
    g.save();
    g.beginPath();
    if (this.mode==="free") {
      for (const p of this.points) {const s=client(p); g.lineTo(s.x,s.y);}
      g.closePath();
    } else g.rect(first.x,first.y,end.x-first.x,end.y-first.y);
    g.fillStyle="#ffd98825"; g.fill("evenodd");
    g.lineWidth=3; g.strokeStyle="#151922"; g.stroke();
    g.setLineDash([6,4]); g.lineWidth=2; g.strokeStyle="#ffd988"; g.stroke();
    g.restore();
  }
  async place(repeat) {
    const clip=this.clip;
    const rect=placement(clip,this.cursor,this.scale);
    this.busy=true;
    this.refresh();
    try {
      if (!clip.path) {
        const name=await askName(clip,this.events.signal);
        if (!this.isCurrent()) return this.close();
        if (name===null) {
          this.busy=false;
          return this.refresh();
        }
        clip.baseName=name;
      }
      const src=await upload(clip,()=>this.isCurrent());
      if (!src || !this.isCurrent()) return this.close();
      const result=await this.scene.createEmbeddedDocuments("Tile",[asTile(rect,src,this.level,this.scene,clip.baseName ? clip.fileName : null)]);
      if (!this.isCurrent()) return this.close();
      if (!result?.length) throw Error("Keine Kachel erstellt.");
      last=clip;
      if (!repeat) return this.close();
      this.busy=false;
      this.refresh();
    } catch (error) {
      if (!this.isCurrent()) return this.close();
      console.error("Asset Stamp",error);
      this.busy=false;
      this.refresh(clip.path ? "PNG gespeichert. Kachel konnte nicht platziert werden. Erneut klicken oder Esc drücken." :
        "Speichern fehlgeschlagen. Prüfe Upload- und Ordnerrechte im Weltordner. Esc schließt.");
    }
  }
  close() {
    this.events.abort();
    if (this.drag!=null && this.board.hasPointerCapture?.(this.drag)) this.board.releasePointerCapture(this.drag);
    if (active===this && this.board) this.board.style.cursor=this.oldCursor;
    this.menu?.remove();
    this.screen?.remove();
    if (active===this) active=null;
  }
}
