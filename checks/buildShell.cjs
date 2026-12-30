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
  const image=sharp(Buffer.from(logo[1],"base64"))
   .extract({left:86,top:43,width:212,height:170})
   .resize(size,size,{fit:"contain",background:"#040a1f"});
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
