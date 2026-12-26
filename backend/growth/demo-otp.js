import { otp } from "./identity.js";
if (!["test", "development"].includes(process.env.NODE_ENV))
  throw Error("Local sandbox only");
const email = process.argv[2];
if (!["admin@example.test", "ads@example.test"].includes(email))
  throw Error("Pass the seeded admin or ads email");
console.log(otp(email));
