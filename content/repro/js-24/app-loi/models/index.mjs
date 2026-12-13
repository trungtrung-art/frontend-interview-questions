// Barrel file: gom export của cả thư mục models.
export * from './user.mjs';
export * from './admin.mjs';

// Ghi lại lúc thân module này bắt đầu chạy, để repro thấy thứ tự đánh giá.
(globalThis.thuTuDanhGia ??= []).push('index.mjs');
