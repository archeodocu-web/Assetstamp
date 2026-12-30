// Treat the input as a single filename component, never as a path.
export function stem(value) {
  let name=value.normalize("NFC").trim().replace(/(?:\.png)+$/i,"")
    .replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-+|-+$/g,"");
  name=Array.from(name).slice(0,60).join("").replace(/-+$/,"");
  if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i.test(name)) name="Stempel-"+name;
  return name;
}

export function availableName(base,files) {
  const used=new Set(files.map(path=>{
    let file=path.split("/").pop();
    try {file=decodeURIComponent(file);} catch {}
    return file.normalize("NFC").toLowerCase();
  }));
  let candidate=base+".png";
  for (let i=2;used.has(candidate.toLowerCase());i++) candidate=base+"-"+i+".png";
  return candidate;
}

export function askName(clip,signal) {
  if (signal.aborted) return Promise.resolve(null);
  const dialog=document.createElement("dialog");
  dialog.id="kartenstempel-name";
  dialog.setAttribute("aria-labelledby","ks-title");
  dialog.innerHTML='<form><h2 id="ks-title">Stempel benennen</h2>'+
    '<div class="ks-fields"><div class="ks-img"></div><label>Dateiname'+
    '<input type="text" maxlength="60" placeholder="z. B. Holzkiste" autocomplete="off" autofocus aria-describedby="ks-output"></label></div>'+
    '<div id="ks-output" role="status"></div><div class="ks-actions">'+
    '<button type="button">Abbrechen</button><button type="submit">Platzieren</button></div></form>';
  const input=dialog.querySelector("input"), submit=dialog.querySelector('[type="submit"]');
  const thumb=document.createElement("canvas");
  const scale=Math.min(144/clip.img.width,144/clip.img.height);
  thumb.width=Math.max(1,Math.round(clip.img.width*scale));
  thumb.height=Math.max(1,Math.round(clip.img.height*scale));
  thumb.getContext("2d").drawImage(clip.img,0,0,thumb.width,thumb.height);
  dialog.querySelector(".ks-img").append(thumb);
  input.value=clip.baseName ?? "";
  function preview() {
    const name=stem(input.value);
    submit.disabled=!!input.value.trim() && !name;
    dialog.querySelector("#ks-output").textContent=submit.disabled ?
      "Bitte einen Namen mit Buchstaben oder Zahlen eingeben." :
      name ? name+".png · Bei Bedarf nummeriert" : "Leer lassen für einen automatischen Dateinamen.";
  }
  input.oninput=preview;
  preview();
  return new Promise((resolve,reject)=>{
    const finish=value=>{
      signal.removeEventListener("abort",cancel);
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };
    const cancel=()=>finish(null);
    dialog.querySelector('[type="button"]').onclick=cancel;
    dialog.oncancel=e=>{e.preventDefault();cancel();};
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if (e.key==="Escape" && !e.isComposing) {e.preventDefault();cancel();}
    };
    dialog.querySelector("form").onsubmit=e=>{
      e.preventDefault();
      if (!submit.disabled) finish(stem(input.value));
    };
    signal.addEventListener("abort",cancel,{once:true});
    document.body.append(dialog);
    try {dialog.showModal();input.focus();input.select();}
    catch(error) {signal.removeEventListener("abort",cancel);dialog.remove();reject(error);}
  });
}
