const dir = process.argv[2] === "native" ? "native/web" : "dist";
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync, readdirSync } = require("node:fs");
const sharp = require("sharp");
async function generate() {
	const logo = readFileSync("src/logo.ts", "utf8").match(
		/base64,([A-Za-z0-9+/=]+)/,
	);
	if (!logo) throw Error("Missing brand image");
	const sizes = [180, 192, 512];
	for (const size of sizes) {
  // Isolate the orbit mark above the wordmark. Remove the near-black
  // matte so it blends into the illuminated badge at every size.
  const mark=await sharp(Buffer.from(logo[1],"base64"))
   .extract({left:98,top:68,width:186,height:122})
   .resize(Math.round(size*.76)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(let i=0;i<mark.data.length;i+=4){
   mark.data[i+3]=Math.max(0,Math.min(255,(mark.data[i+2]-44)*3));
  }
  const badge=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
   <defs>
    <radialGradient id="sky" cx=".68" cy=".88" r=".84">
     <stop stop-color="#1247aa"/><stop offset=".64" stop-color="#081e50"/><stop offset="1" stop-color="#040a1f"/>
    </radialGradient>
    <linearGradient id="rim" x2=".68" y2="1">
     <stop stop-color="#24edff"/><stop offset=".52" stop-color="#134695"/><stop offset="1" stop-color="#419dff"/>
    </linearGradient>
   </defs>
   <circle cx="256" cy="256" r="248" fill="url(#sky)" stroke="url(#rim)" stroke-width="10"/>
   <path d="M152 111v-36m-18 18h36M376 389v30m-15-15h30" stroke="#7ffaff" stroke-width="7" stroke-linecap="round"/>
  </svg>`);
  const composite=await sharp(badge).composite([{input:mark.data,raw:mark.info,gravity:"centre"}]).png().toBuffer();
  const image=sharp(composite);
  const file=`${dir}/factory-${size}.png`;
  if(size===180){
   // The Apple touch icon is linked from every sign-in page. Reduce
   // compression noise in the WebP source before lossless PNG encoding.
   // Keep 16 levels per channel and preserve the original navy background.
   const bg=[4,10,31];
   const pixels=await image.flatten({background:"#040a1f"}).toColourspace("srgb").raw().toBuffer();
   if(pixels.length!==size*size*3)throw Error("Unexpected touch icon channels");
   const original=Buffer.from(pixels);
   for(let i=0;i<pixels.length;i+=3){
    const navy=bg.every((v,c)=>Math.abs(pixels[i+c]-v)<=10);
    for(let c=0;c<3;c++)pixels[i+c]=navy?bg[c]:17*Math.round(pixels[i+c]/17);
   }
   await sharp(pixels,{raw:{width:size,height:size,channels:3}})
    .png({compressionLevel:9,adaptiveFiltering:false}).toFile(file);
   const result=await sharp(file).raw().toBuffer({resolveWithObject:true});
   if(result.info.width!==size||result.info.height!==size||result.data.length!==original.length||
    result.data.some((v,i)=>Math.abs(v-original[i])>10))throw Error("Touch icon differs from source");

  }else{
   await image.png({palette:true,colours:128,compressionLevel:9}).toFile(file);
  }

	}
	const paths = [
		"/",
		"/factory.webmanifest",
		...sizes.map((n) => `/factory-${n}.png`),
		...readdirSync(dir + "/assets")
			.filter((n) => /\.(js|css)$/.test(n))
			.sort()
			.map((n) => `/assets/${n}`),
	];
	const hash = createHash("sha256");
	const worker = readFileSync("checks/shell.js", "utf8");
	hash.update(worker);
	const digests = {};
	for (const path of paths) {
		const bytes = readFileSync(
			path === "/" ? dir + "/index.html" : `${dir}${path}`,
		);
		hash.update(path).update(bytes);
		digests[path] = createHash("sha256").update(bytes).digest("base64");
	}
	const name = `netvibe-factory-shell-${hash.digest("hex").slice(0, 24)}`;
	writeFileSync(
		dir + "/sw.js",
		`const version=${JSON.stringify(name)}, files=${JSON.stringify(paths)},digests=${JSON.stringify(digests)};\n${worker}`,
	);
	console.log("Built versioned public shell with", paths.length, "files");
}
generate().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
