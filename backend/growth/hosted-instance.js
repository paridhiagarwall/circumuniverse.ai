// Stands in for one function instance. Used only by growth/hosted-drill.sh.
import http from "node:http";
const { default: handler } = await import("../../growth/api/index.js");
http.createServer(handler).listen(Number(process.env.PORT), "127.0.0.1");
