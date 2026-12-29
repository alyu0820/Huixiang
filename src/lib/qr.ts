import qrcode from 'qrcode-generator'

/**
 * Builds a QR Code module matrix (true = dark) for a short ASCII/UTF-8 payload.
 * Error-correction level M keeps the code scannable even when the poster is
 * shown at a reduced size on phones. Throws for an empty payload.
 */
export function buildQrMatrix(text: string): boolean[][] {
  const payload = text.trim()
  if (!payload) throw new Error('二维码内容不能为空')
  const code = qrcode(0, 'M')
  code.addData(payload, 'Byte')
  code.make()
  const count = code.getModuleCount()
  const matrix: boolean[][] = []
  for (let row = 0; row < count; row += 1) {
    const line: boolean[] = []
    for (let column = 0; column < count; column += 1) {
      line.push(code.isDark(row, column))
    }
    matrix.push(line)
  }
  return matrix
}
