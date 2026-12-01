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
  console.log("Fetching https://kanmani-sd.vercel.app/invitation ...");
  const inv = await fetchUrl("https://kanmani-sd.vercel.app/invitation");
  console.log("Invitation Status:", inv.status);
  console.log("Age header:", inv.headers["age"]);
  console.log("x-vercel-id:", inv.headers["x-vercel-id"]);
  console.log('Contains "Our Wedding Invitation":', inv.data.includes("Our Wedding Invitation"));
  console.log('Contains "Are Getting Married":', inv.data.includes("Are Getting Married"));
  console.log('Contains "BrahmaChary":', inv.data.includes("BrahmaChary"));
  console.log('Contains "Bhrahma":', inv.data.includes("Bhrahma"));
  console.log('Contains "of Aminpur, Hyderabad":', inv.data.includes("of Aminpur, Hyderabad"));
  console.log('Contains "Around 10:00 AM":', inv.data.includes("Around 10:00 AM"));
  console.log('Contains "Around 6:00 PM":', inv.data.includes("Around 6:00 PM"));
  console.log('Contains "08:08 AM":', inv.data.includes("08:08 AM"));
  console.log('Contains "Sruthi":', inv.data.includes("Sruthi"));
  console.log('Contains "9390808327":', inv.data.includes("9390808327"));
  console.log('Contains "8919492032":', inv.data.includes("8919492032"));

  console.log("\nFetching https://kanmani-sd.vercel.app/ ...");
  const home = await fetchUrl("https://kanmani-sd.vercel.app/");
  console.log("Home Status:", home.status);
  console.log('Home contains "Eco Villagio Resorts, Hyderabad":', home.data.includes("Eco Villagio Resorts, Hyderabad"));
  console.log('Home contains "Gummadavelly":', home.data.includes("Gummadavelly"));
  console.log('Home contains "Sruthi":', home.data.includes("Sruthi"));
  console.log('Home contains "9390808327":', home.data.includes("9390808327"));
  console.log('Home contains "8919492032":', home.data.includes("8919492032"));
  console.log('Home contains "Mehndi":', home.data.includes("Mehndi"));

  console.log("\nFetching https://kanmani-sd.vercel.app/locations ...");
  const loc = await fetchUrl("https://kanmani-sd.vercel.app/locations");
  console.log("Locations Status:", loc.status);
  console.log('Locations contains "Eco Villagio Resorts, Hyderabad":', loc.data.includes("Eco Villagio Resorts, Hyderabad"));
  console.log('Locations contains "0x3bcba99ad6db6b69:0x88e11679354fa45a":', loc.data.includes("0x3bcba99ad6db6b69:0x88e11679354fa45a"));
}

verify().catch(console.error);
