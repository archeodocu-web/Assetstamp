import {availableName} from "./naming.mjs";
const ID = "kartenstempel";
let prepared;

export async function upload(clip, isCurrent) {
  if (clip.path) return clip.path;
  const base = foundry.applications.apps.FilePicker;
  const picker = base.implementation ?? base;
  const parent = "worlds/" + game.world.id;
  const folder = parent + "/" + ID;
  const blob = await new Promise(resolve => clip.img.toBlob(resolve, "image/png"));
  if (!isCurrent()) return null;
  if (!blob) throw Error("Der Bildausschnitt konnte nicht als PNG erzeugt werden.");
  if (prepared !== folder) {
    const exists = async () => {
      const listing = await picker.browse("data",parent);
      return listing.dirs.some(d => d.replace(/\/$/,"").split("/").pop() === ID);
    };
    if (!await exists()) {
      if (!isCurrent()) return null;
      try { await picker.createDirectory("data",folder); }
      catch (error) { if (!await exists()) throw error; }
    }
    prepared = folder;
  }
  if (!isCurrent()) return null;
  const name = clip.baseName
    ? availableName(clip.baseName,(await picker.browse("data",folder)).files)
    : "stempel-" + Date.now() + "-" + foundry.utils.randomID(8) + ".png";
  if (!isCurrent()) return null;
  const file = new File([blob],name,{type:blob.type});
  try {
    const result = await picker.upload("data", folder, file, {}, {notify:false});
    if (!result?.path) throw Error("Upload fehlgeschlagen.");
    clip.path = result.path;
    clip.fileName = name.slice(0,-4);
    return result.path;
  } catch (error) {
    prepared = undefined;
    throw error;
  }
}

export function asTile(rect, src, level, scene, name) {
  const elevation = Number.isFinite(level?.elevation?.bottom) ? level.elevation.bottom : 0;
  let sort = 0;
  for (const tile of scene.tiles) {
    if (tile.elevation === elevation && Number.isFinite(tile.sort)) sort = Math.max(sort,tile.sort);
  }
  return {...rect, texture:{src}, elevation, sort:sort+1, hidden:false, locked:false,
    ...(level?.id ? {levels:[level.id], name:name || "Kartenstempel"} : {})};
}
