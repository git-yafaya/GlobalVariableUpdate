// 开发用：以允许跨域、不缓存的方式提供 dist/，供酒馆助手脚本通过 import 加载最新构建。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = 8765;

createServer(async (request, response) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  const name = new URL(request.url, `http://127.0.0.1:${PORT}`).pathname.replace(/^\/+/, '');
  if (!/^[\w.-]+\.js$/.test(name)) {
    response.writeHead(404, headers).end();
    return;
  }
  try {
    const body = await readFile(new URL(`./dist/${name}`, import.meta.url));
    response.writeHead(200, { ...headers, 'Content-Type': 'text/javascript; charset=utf-8' }).end(body);
  } catch (error) {
    // 报错信息含本机路径，只在终端打印；响应头允许任意来源读取，不能把它发出去
    if (error.code !== 'ENOENT') console.error(error);
    response.writeHead(error.code === 'ENOENT' ? 404 : 500, headers).end();
  }
}).listen(PORT, '127.0.0.1', () => console.log(`GVU 开发服务器：http://127.0.0.1:${PORT}/gvu.js`));
