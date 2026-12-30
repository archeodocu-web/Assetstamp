// Take raw pixels from one sprite, never from the composited GM viewport.
function sourceTransform(mesh, src, stage) {
  const size = mesh.texture?.orig ?? mesh.texture;
  const w = size?.width, h = size?.height;
  const sw = src.naturalWidth || src.videoWidth || src.width;
  const sh = src.naturalHeight || src.videoHeight || src.height;
  if (!(w && h && sw && sh) || mesh.texture?.trim || mesh.texture?.rotate)
    throw Error("Diese Bildtextur wird nicht unterstützt.");
  const x = -(mesh.anchor?.x ?? 0) * w, y = -(mesh.anchor?.y ?? 0) * h;
  const point = p => mesh.canvasTransform?.apply
    ? mesh.canvasTransform.apply(p)
    : stage.toLocal(mesh.toGlobal(p));
  const o = point({x, y}), u = point({x:x+w, y}), v = point({x, y:y+h});
  const m = new DOMMatrix([(u.x-o.x)/sw, (u.y-o.y)/sw, (v.x-o.x)/sh, (v.y-o.y)/sh, o.x, o.y]);
  const inv = m.inverse();
  if (![inv.a, inv.b, inv.c, inv.d, inv.e, inv.f].every(Number.isFinite))
    throw Error("Die Bildposition konnte nicht ermittelt werden.");
  return {m, sw, sh, inv};
}

function surface(w,h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function bounds(points) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left,p.x); top = Math.min(top,p.y);
    right = Math.max(right,p.x); bottom = Math.max(bottom,p.y);
  }
  return {x:left, y:top, width:right-left, height:bottom-top};
}

export function crop({mesh, src, stage}, points, masked, soft) {
  if (!src || !mesh) throw Error("Kein auslesbares Bild. Prüfe den Hintergrund oder wähle eine Bildkachel.");
  const box = bounds(points);
  if (box.width < 3 || box.height < 3 || (masked && points.length < 3))
    throw Error("Bitte eine größere Fläche markieren.");
  const {m, sw, sh, inv} = sourceTransform(mesh, src, stage);
  const corners = masked ? points : [points[0], points.at(-1),
    {x:box.x, y:box.y}, {x:box.x+box.width, y:box.y+box.height},
    {x:box.x+box.width, y:box.y}, {x:box.x, y:box.y+box.height}];
  for (const p of corners) {
    const {x,y} = inv.transformPoint(p);
    if (x < -0.01 || y < -0.01 || x > sw+0.01 || y > sh+0.01)
      throw Error("Die Auswahl liegt teilweise außerhalb des Quellbildes.");
  }
  // Sample at the source's native pixel density, independently of camera zoom.
  const w = Math.max(1, Math.round(box.width * Math.hypot(inv.a, inv.b)));
  const h = Math.max(1, Math.round(box.height * Math.hypot(inv.c, inv.d)));
  if (w > 4096 || h > 4096 || w*h > 12000000)
    throw Error("Ausschnitt zu groß. Bitte kleiner markieren (max. 4096 px je Seite und 12 MP).");
  const img = surface(w,h), ctx = img.getContext("2d", {willReadFrequently:true});
  const sx = w / box.width, sy = h / box.height;
  const map = new DOMMatrix().scale(sx,sy).translate(-box.x,-box.y).multiply(m);
  ctx.setTransform(map);
  ctx.drawImage(src,0,0,sw,sh);
  ctx.resetTransform();
  if (masked || soft) {
    const mask = surface(w,h), g = mask.getContext("2d");
    g.beginPath();
    if (masked) {
      for (const p of points) g.lineTo((p.x-box.x)*sx, (p.y-box.y)*sy);
      g.closePath();
    } else g.rect(0,0,w,h);
    g.fill("evenodd");
    ctx.globalCompositeOperation = "destination-in";
    if (soft) {
      ctx.drawImage(mask,0,0);
      const r = Math.min(20, Math.min(w,h)*0.035);
      g.globalCompositeOperation = "destination-out";
      g.lineWidth = 2*r;
      g.lineJoin = "round";
      g.stroke();
      ctx.filter = 'blur(' + (r * 0.6) + 'px)';
    }
    ctx.drawImage(mask,0,0);
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
  }
  const bytes = ctx.getImageData(0,0,w,h).data;
  let visible = false;
  for (let i=3;i<bytes.length;i+=4) if (bytes[i]) {visible=true; break;}
  if (!visible) throw Error("Der Ausschnitt ist leer. Markiere eine größere Fläche oder wähle eine andere Quelle.");
  return {img, width:Math.round(box.width), height:Math.round(box.height)};
}

export function placement(clip, cursor, scale) {
  const width = Math.max(1,Math.round(clip.width*scale));
  const height = Math.max(1,Math.round(clip.height*scale));
  return {width, height, x:Math.round(cursor.x-width/2), y:Math.round(cursor.y-height/2)};
}
