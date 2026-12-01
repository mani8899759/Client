const https = require("https");

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, data }));
      })
      .on("error", reject);
  });
}

async function verify() {
  const routes = ["/", "/invitation", "/events", "/events/haldi", "/locations"];
  for (const r of routes) {
    const res = await fetchUrl(`https://kanmani-sd.vercel.app${r}`);
    const has11 = res.data.includes("11:00 AM");
    const hasOld10 = res.data.includes("10:00 AM") || res.data.includes("Around 10:00");
    console.log(
      `${r} -> status=${res.status}, has11:00AM=${has11}, hasOld10:00AM=${hasOld10}, x-vercel-id=${res.headers["x-vercel-id"]}`
    );
    if (r === "/invitation") {
      console.log(
        "  /invitation checks:",
        "hasLivestreamCardClass=",
        res.data.includes("md:aspect-video"),
        "hasTranslateY=",
        res.data.includes("translate-y-1.5"),
        "hasSangeetAround6=",
        res.data.includes("Around 6:00 PM"),
        "hasWedding0808=",
        res.data.includes("08:08 AM")
      );
    }
  }
}

verify().catch(console.error);
