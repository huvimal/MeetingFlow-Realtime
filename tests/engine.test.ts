import { describe, expect, test } from 'vitest'
import { addressee, features } from '../src/engine/classify'
import { findDeadline } from '../src/engine/deadline'
import { title } from '../src/engine/items'
import { parseTranscript } from '../src/engine/transcript'
import { csv, ics, markdown } from '../src/export'
import { texts } from '../src/i18n'

// Wednesday 16 December 2026
const due = (text: string, on = '2026-12-16') => { const d = findDeadline(text, on); return d && [d.date, d.time].filter(Boolean).join(' ') }

test.each([
  ['gửi trong hôm nay', '2026-12-16'], ['gửi trước 5 giờ chiều nay', '2026-12-16 17:00'], ['ngày mai em gửi', '2026-12-17'], ['sáng mai', '2026-12-17'], ['mai nhé', '2026-12-17'], ['trước 9h30 sáng mai', '2026-12-17 09:30'], ['ngày kia', '2026-12-18'],
  ['trước thứ Sáu', '2026-12-18'], ['thứ Tư', '2026-12-23'], ['sáng thứ Hai', '2026-12-21'], ['thứ Ba tuần sau', '2026-12-22'], ['thứ Sáu tuần này', '2026-12-18'], ['đầu tuần sau', '2026-12-21'], ['trong tuần sau', '2026-12-25'], ['trong tuần này', '2026-12-18'],
  ['cuối tháng', '2026-12-31'], ['cuối tháng sau', '2027-01-31'], ['trong 3 ngày nữa', '2026-12-19'], ['hai tuần nữa', '2026-12-30'], ['ngày 25 tháng 12', '2026-12-25'], ['trước ngày 5/1', '2027-01-05'], ['15/1/2027', '2027-01-15'], ['lúc 14:00 ngày 20/12', '2026-12-20 14:00'],
])('deadline: %s', (text, want) => expect(due(text)).toBe(want))
test.each(['em đã gửi hôm thứ Hai tuần trước', 'ngày 31/2', 'giảm 15%', 'Mai gửi báo cáo', 'mỗi ngày', 'tỷ lệ là 3/4 tổng số', 'năm nay', 'báo cáo tháng trước'])('no deadline: %s', (text) => expect(due(text)).toBeNull())
test('the end of the week seen from a Saturday is that Saturday', () => expect(due('trong tuần này', '2026-12-19')).toBe('2026-12-19'))
test('decomposed accents work after the transcript is read', () => expect(due(parseTranscript('Lan: gửi trước thứ Sáu'.normalize('NFD'))[0]!.text)).toBe('2026-12-18'))

describe('who', () => {
  const people = ['Nguyễn Thị Lan', 'Trần Minh', 'Hùng']
  test.each([['Minh gửi báo giá nhé', 'Trần Minh'], ['Nhờ chị Lan xem giúp', 'Nguyễn Thị Lan'], ['Lan vừa báo là Hùng phải kiểm tra kho', 'Hùng'], ['Giao cho Vy làm slide', 'Vy'], ['Hoa ơi, em gửi file nhé', 'Hoa'], ['Cả nhóm nhớ chấm công', null], ['Khách hàng thông minh lắm', null]])('%s', (text, want) => expect(addressee(text, 'Phúc', people)).toBe(want))
  test('the speaker is not the person spoken to', () => expect(addressee('Minh đây, Hùng gửi giúp mình nhé', 'Trần Minh', people)).toBe('Hùng'))
})

test('the model never sees names or dates', () => {
  const out = features('Minh gửi báo giá trước thứ Sáu nhé', ['Trần Minh'])
  expect(out).toContain('nname gửi'); expect(out).toContain('ddue nhé'); expect(out.join(' ')).not.toMatch(/minh|sáu/)
})

test.each([['Hà ơi, em nhớ soạn biên bản nghiệm thu trước thứ Sáu nhé.', 'Hà', 'Soạn biên bản nghiệm thu'], ['Để em gọi lại cho bên vận chuyển trong chiều nay.', 'Trang', 'Gọi lại cho bên vận chuyển'], ['Nhờ anh Quân đổi nhà in danh thiếp giúp em với ạ.', 'Quân', 'Đổi nhà in danh thiếp'], ['Em sẽ làm.', 'Vy', 'Em sẽ làm.']])('title: %s', (text, owner, want) => expect(title(text, findDeadline(text, '2026-12-16'), owner)).toBe(want))

test('transcripts: names, times, subtitles and several sentences a turn', () => {
  expect(parseTranscript('[09:05] Trần Minh: Xong rồi. Giá 1.200.000 đồng nhé!\nvà thêm thuế\nLan (Kế toán): Ok')).toEqual([
    { speaker: 'Trần Minh', text: 'Xong rồi.' }, { speaker: 'Trần Minh', text: 'Giá 1.200.000 đồng nhé!' }, { speaker: 'Trần Minh', text: 'và thêm thuế' }, { speaker: 'Lan (Kế toán)', text: 'Ok' }])
  expect(parseTranscript('WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n<v Lan>Chào mọi người</v>\n')).toEqual([{ speaker: 'Lan', text: 'Chào mọi người' }])
})

describe('export', () => {
  const m = { title: 'Họp; tuần', date: '2026-12-16', tasks: [{ text: '=SUM(A1) "x"', owner: 'Lan', date: '2026-12-31', time: '' }, { text: 'Gọi khách, rất '.repeat(8), owner: '', date: '2026-12-18', time: '17:00' }, { text: 'Không hạn', owner: '', date: '', time: '' }], decisions: ['Thêm ca tối'], questions: [] }
  test('csv cannot run formulas', () => expect(csv(m, texts.vi)).toContain(`"'=SUM(A1) ""x""","Lan","31/12/2026"`))
  test('calendar', () => {
    const out = ics(m, new Date('2026-12-16T01:00:00Z'))
    expect(out).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101'); expect(out).toContain('DTSTART:20261218T170000'); expect(out.match(/BEGIN:VEVENT/g)).toHaveLength(2); expect(out).toContain('Họp\\; tuần')
    expect(out.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true)
  })
  test('minutes', () => { const out = markdown(m, texts.vi); expect(out).toContain('- [ ] Không hạn (Người làm: chưa rõ; Hạn: chưa rõ)'); expect(out).not.toContain('Câu hỏi đã nêu') })
})
