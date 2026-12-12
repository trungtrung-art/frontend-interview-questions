// Server giả lập cho repro js-18. run.mjs chạy file này trong process con.
// Tham số: node app.mjs <che-do>
//   mac-dinh : không gắn handler nào (hành vi mặc định của Node)
//   chi-log  : process.on('unhandledRejection') chỉ ghi log rồi chạy tiếp
//   tat-em   : ghi log, đặt exitCode = 1, server.close() để request đang chạy xong rồi mới thoát
import http from 'node:http';

const cheDo = process.argv[2] ?? 'mac-dinh';

// Trạng thái trong bộ nhớ: cờ "đang ghi audit". Hàm ghi audit bật cờ rồi mới tắt ở cuối,
// không có finally, nên khi nó ném lỗi giữa chừng, cờ bị kẹt ở true.
let dangGhiAudit = false;

async function ghiAudit() {
  dangGhiAudit = true;
  await new Promise((r) => setImmediate(r)); // giả lập gọi dịch vụ audit qua mạng
  throw new Error('audit service down');
  // dòng dưới không bao giờ chạy
  // dangGhiAudit = false;
}

const server = http.createServer((req, res) => {
  if (req.url === '/slow') {
    // Request chậm đang xử lý dở khi lỗi xảy ra.
    console.log('slow-started');
    setTimeout(() => res.end('slow ok'), 500);
    return;
  }
  if (req.url === '/boom') {
    ghiAudit(); // promise trôi nổi: không await, không .catch
    res.statusCode = 202;
    res.end('accepted');
    return;
  }
  if (req.url === '/state') {
    res.end(String(dangGhiAudit));
    return;
  }
  res.statusCode = 404;
  res.end();
});

if (cheDo === 'chi-log') {
  process.on('unhandledRejection', (reason) => {
    console.error(`[chi-log] unhandled rejection: ${reason.message}`);
  });
}

if (cheDo === 'tat-em') {
  process.on('unhandledRejection', (reason) => {
    console.error(`[fatal] unhandled rejection: ${reason.message}`);
    process.exitCode = 1;
    server.close(() => console.log('closed-gracefully'));
    // Lưới an toàn: quá hạn mà chưa đóng xong thì buộc thoát. unref() để timer này không giữ process sống.
    setTimeout(() => {
      console.error('forced-exit');
      process.exit(1);
    }, 5000).unref();
  });
}

server.listen(0, '127.0.0.1', () => console.log(`port ${server.address().port}`));
