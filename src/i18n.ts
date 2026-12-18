import type { Kind } from './engine/classify'
export type Lang = 'vi' | 'en'

const vi = {
  switch: 'English', switchTo: 'en' as Lang, locale: 'vi-VN',
  name: 'Tên cuộc họp', date: 'Ngày họp', unnamed: 'Cuộc họp không tên', sampleTitle: 'Họp tuần nhóm Vận hành',
  listen: 'Nghe cuộc họp', stop: 'Dừng nghe', paste: 'Dán biên bản', file: 'Mở tệp', sample: 'Dùng cuộc họp mẫu', clear: 'Cuộc họp mới',
  micNote: 'Trình duyệt chuyển giọng nói thành chữ. Chrome và Edge gửi âm thanh tới máy chủ của hãng để làm việc này, nên chỉ dùng khi mọi người trong họp đồng ý.',
  noMic: 'Trình duyệt này không chuyển được giọng nói thành chữ. Hãy dùng Chrome hoặc Edge, hoặc dán biên bản có sẵn.', micDenied: 'Chưa được phép dùng micro. Hãy cho phép trong cài đặt của trang rồi thử lại.', micFailed: 'Mất kết nối tới dịch vụ chuyển giọng nói. Những gì đã ghi vẫn còn.',
  who: 'Ai đang nói', addPerson: 'Thêm người', personName: 'Tên người', add: 'Thêm',
  pasteHint: 'Mỗi lượt nói một dòng, ví dụ “Lan: Em sẽ gửi báo giá trước thứ Sáu.” Cũng nhận phụ đề .vtt và .srt.', use: 'Đọc biên bản', cancel: 'Đóng', badFile: 'Không đọc được tệp này. Dùng .txt, .vtt, .srt hoặc .md.',
  line: 'Gõ một câu vừa nói', send: 'Ghi lại',
  said: 'Lời đã nói', empty: 'Chưa có lời nào. Bấm nghe, dán biên bản, hoặc gõ một câu ở dưới.',
  tasks: (n: number) => `${n} việc cần làm`, decisions: 'Đã chốt', questions: 'Câu hỏi đã nêu', noTasks: 'Việc được giao hoặc tự nhận sẽ hiện ở đây.',
  later: 'Sau đó', noDate: 'Chưa có hạn', nobody: 'Chưa rõ ai làm', owner: 'Người làm', due: 'Hạn', task: 'Việc', said2: 'Nguyên văn', unsure: 'Nên xem lại', approve: 'Đúng rồi', approved: 'Đã xác nhận', remove: 'Không phải việc',
  heard: (s: string) => `nghe được: “${s}”`, after: (s: string) => `ngay sau câu: “${s}”`,
  change: 'Câu này là', kinds: { assign: 'Giao việc', commit: 'Tự nhận việc', decision: 'Quyết định', question: 'Câu hỏi', other: 'Không cần ghi' } as Record<Kind, string>,
  copy: 'Chép biên bản', copied: 'Đã chép', csv: 'Tải CSV', ics: 'Tải lịch (.ics)', icsHint: 'Chỉ gồm việc có hạn.',
  private: 'Việc phân loại chạy trong trình duyệt. Biên bản không được gửi đi và mất khi bạn đóng trang.', code: 'Mã nguồn và kết quả đo',
  md: { owner: 'Người làm', due: 'Hạn', none: 'chưa rõ' },
}
const en: typeof vi = {
  switch: 'Tiếng Việt', switchTo: 'vi', locale: 'en-GB',
  name: 'Meeting name', date: 'Meeting date', unnamed: 'Untitled meeting', sampleTitle: 'Họp tuần nhóm Vận hành',
  listen: 'Listen to the meeting', stop: 'Stop listening', paste: 'Paste a transcript', file: 'Open a file', sample: 'Use the sample meeting', clear: 'New meeting',
  micNote: 'Your browser turns speech into text. Chrome and Edge send the audio to their maker’s servers to do so, so use this only when everyone in the meeting agrees.',
  noMic: 'This browser cannot turn speech into text. Use Chrome or Edge, or paste a transcript.', micDenied: 'The microphone is not allowed. Allow it in the site settings and try again.', micFailed: 'Lost the connection to the speech service. Everything written so far is kept.',
  who: 'Who is speaking', addPerson: 'Add a person', personName: 'Name', add: 'Add',
  pasteHint: 'One turn a line, such as “Lan: Em sẽ gửi báo giá trước thứ Sáu.” Subtitle files (.vtt, .srt) work too. The app reads Vietnamese.', use: 'Read transcript', cancel: 'Close', badFile: 'This file could not be read. Use .txt, .vtt, .srt or .md.',
  line: 'Type what was just said, in Vietnamese', send: 'Write down',
  said: 'What was said', empty: 'Nothing yet. Start listening, paste a transcript, or type a sentence below.',
  tasks: (n) => `${n} task${n === 1 ? '' : 's'}`, decisions: 'Decided', questions: 'Questions raised', noTasks: 'Work that someone assigns or takes on appears here.',
  later: 'Later', noDate: 'No deadline', nobody: 'Owner unclear', owner: 'Owner', due: 'Due', task: 'Task', said2: 'As said', unsure: 'Worth checking', approve: 'Correct', approved: 'Confirmed', remove: 'Not a task',
  heard: (s) => `heard: “${s}”`, after: (s) => `right after: “${s}”`,
  change: 'This sentence is', kinds: { assign: 'Task for someone', commit: 'Task for the speaker', decision: 'Decision', question: 'Question', other: 'Nothing to note' },
  copy: 'Copy minutes', copied: 'Copied', csv: 'Download CSV', ics: 'Download calendar (.ics)', icsHint: 'Only tasks with a deadline.',
  private: 'Sorting runs in your browser. The transcript is not sent anywhere and is gone when you close the page.', code: 'Source code and measurements',
  md: { owner: 'Owner', due: 'Due', none: 'unclear' },
}
export const texts = { vi, en }
export type T = typeof vi
