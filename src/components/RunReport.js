import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { format, differenceInMinutes } from 'date-fns'
import { STATIONS, DEFAULT_CHECKS, getChecksForStation } from '../store'

export function generateRunReport(batch, logs) {
  const doc = new jsPDF()
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 14
  let y = 20

  // ── Header ──
  doc.setFontSize(20)
  doc.setFont('helvetica', 'bold')
  doc.text('Packaging Line QC Report', margin, y)
  y += 8
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(120)
  doc.text(`Generated ${format(new Date(), 'dd MMM yyyy HH:mm')}`, margin, y)
  doc.setTextColor(0)
  y += 10

  // ── Run Details ──
  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.text('Run Details', margin, y)
  y += 6

  const startDate = batch.startedAt || batch.createdAt
  const endDate = batch.closedAt || batch.endedAt
  const duration = endDate ? differenceInMinutes(new Date(endDate), new Date(startDate)) : null
  const durationStr = duration !== null ? `${Math.floor(duration / 60)}h ${duration % 60}m` : 'In progress'

  const details = [
    ['Batch ID', batch.name || '—'],
    ['Beer Name', batch.beerName || '—'],
    ['Style', batch.beerStyle || '—'],
    ['Package Type', batch.packageType || '—'],
    ['Started', startDate ? format(new Date(startDate), 'dd MMM yyyy HH:mm') : '—'],
    ['Ended', endDate ? format(new Date(endDate), 'dd MMM yyyy HH:mm') : '—'],
    ['Duration', durationStr],
    ['Status', (batch.status || 'unknown').toUpperCase()],
  ]

  autoTable(doc, {
    startY: y,
    head: [],
    body: details,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 2 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 35, textColor: [100, 100, 100] },
      1: { cellWidth: 'auto' },
    },
    margin: { left: margin },
  })
  y = doc.lastAutoTable.finalY + 8

  // ── Summary Stats ──
  let totalChecks = 0, passCount = 0, failCount = 0, warnCount = 0
  for (const log of logs) {
    if (!log.results) continue
    for (const r of log.results) {
      totalChecks++
      if (r.status === 'pass') passCount++
      else if (r.status === 'fail') failCount++
      else if (r.status === 'warn') warnCount++
    }
  }
  const passRate = totalChecks > 0 ? ((passCount / totalChecks) * 100).toFixed(1) : '—'

  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.text('Summary', margin, y)
  y += 6

  autoTable(doc, {
    startY: y,
    head: [['Total Inspections', 'Total Checks', 'Pass Rate', 'Passes', 'Warnings', 'Failures']],
    body: [[logs.length, totalChecks, `${passRate}%`, passCount, warnCount, failCount]],
    theme: 'grid',
    styles: { fontSize: 9, halign: 'center', cellPadding: 3 },
    headStyles: { fillColor: [215, 119, 6], textColor: 255, fontStyle: 'bold' },
    margin: { left: margin },
  })
  y = doc.lastAutoTable.finalY + 8

  // ── Checks by Station ──
  const stationGroups = {}
  for (const log of logs) {
    if (!stationGroups[log.station]) stationGroups[log.station] = []
    stationGroups[log.station].push(log)
  }

  for (const [stationKey, stationLogs] of Object.entries(stationGroups)) {
    const station = STATIONS[stationKey]
    if (!station) continue

    // Check if we need a new page
    if (y > doc.internal.pageSize.getHeight() - 60) {
      doc.addPage()
      y = 20
    }

    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.text(`${station.name}`, margin, y)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(120)
    doc.text(`${stationLogs.length} inspection${stationLogs.length !== 1 ? 's' : ''}`, margin + doc.getTextWidth(`${station.name}  `), y)
    doc.setTextColor(0)
    y += 5

    const tableHead = ['Time', 'Operator']
    const checks = getChecksForStation(stationKey, batch.specProfileId)
    for (const check of checks) {
      const shortLabel = check.label
        .replace(/\s*\(.*\)/, '')
        .replace('Dissolved ', '')
        .replace('Visual Inspection ', 'Visual ')
      tableHead.push(shortLabel)
    }
    tableHead.push('Notes')

    const tableBody = stationLogs
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
      .map(log => {
        const row = [
          format(new Date(log.timestamp), 'HH:mm'),
          log.operator || '—',
        ]
        for (const check of checks) {
          const result = log.results?.find(r => r.key === check.key)
          if (!result) { row.push('—'); continue }
          if (check.type === 'boolean') {
            row.push(result.value ? 'PASS' : 'FAIL')
          } else {
            row.push(result.value !== undefined && result.value !== '' ? String(result.value) : '—')
          }
        }
        row.push(log.notes || '')
        return row
      })

    autoTable(doc, {
      startY: y,
      head: [tableHead],
      body: tableBody,
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
      headStyles: { fillColor: [68, 64, 60], textColor: 255, fontStyle: 'bold', fontSize: 7 },
      bodyStyles: { textColor: [30, 30, 30] },
      columnStyles: {
        0: { cellWidth: 14 },
        1: { cellWidth: 20 },
      },
      didParseCell: (data) => {
        if (data.section !== 'body') return
        const val = data.cell.raw
        if (val === 'FAIL') {
          data.cell.styles.textColor = [220, 38, 38]
          data.cell.styles.fontStyle = 'bold'
        } else if (val === 'PASS') {
          data.cell.styles.textColor = [22, 163, 74]
        }
        // Highlight out-of-spec numeric values
        const colIdx = data.column.index - 2
        if (colIdx >= 0 && colIdx < checks.length && checks[colIdx].type === 'number') {
          const num = parseFloat(val)
          const check = checks[colIdx]
          if (!isNaN(num)) {
            if (num < check.min || num > check.max) {
              data.cell.styles.textColor = [220, 38, 38]
              data.cell.styles.fontStyle = 'bold'
            }
          }
        }
      },
      margin: { left: margin, right: margin },
    })
    y = doc.lastAutoTable.finalY + 8
  }

  // ── Audit Trail ──
  if (batch.auditTrail && batch.auditTrail.length > 0) {
    if (y > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage()
      y = 20
    }

    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('Audit Trail', margin, y)
    y += 5

    const auditBody = batch.auditTrail.map(entry => [
      format(new Date(entry.timestamp), 'dd MMM yyyy HH:mm'),
      (entry.action || '').toUpperCase(),
      entry.by || '—',
      entry.reason || '—',
    ])

    autoTable(doc, {
      startY: y,
      head: [['Date/Time', 'Action', 'By', 'Reason']],
      body: auditBody,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [68, 64, 60], textColor: 255, fontStyle: 'bold' },
      margin: { left: margin },
    })
    y = doc.lastAutoTable.finalY + 12
  }

  // ── Sign-off Section ──
  if (y > doc.internal.pageSize.getHeight() - 70) {
    doc.addPage()
    y = 20
  }

  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.text('Sign-off', margin, y)
  y += 8

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(100)
  doc.text('I confirm that the above quality control checks have been reviewed and are accurate.', margin, y)
  doc.setTextColor(0)
  y += 12

  const sigWidth = 75
  const sigGap = 15
  const sigY = y

  // QC Operator
  doc.setDrawColor(180)
  doc.line(margin, sigY + 15, margin + sigWidth, sigY + 15)
  doc.setFontSize(8)
  doc.setTextColor(100)
  doc.text('QC Operator', margin, sigY + 20)
  doc.text('Date: _______________', margin, sigY + 26)

  // QA Manager
  const sig2X = margin + sigWidth + sigGap
  doc.line(sig2X, sigY + 15, sig2X + sigWidth, sigY + 15)
  doc.text('QA Manager', sig2X, sigY + 20)
  doc.text('Date: _______________', sig2X, sigY + 26)

  // ── Footer on all pages ──
  const totalPages = doc.internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    const pageH = doc.internal.pageSize.getHeight()
    doc.setFontSize(7)
    doc.setTextColor(160)
    doc.text(`PackLine QC — ${batch.name || 'Report'} — Page ${i} of ${totalPages}`, margin, pageH - 8)
    doc.text(`Confidential`, pageWidth - margin - 20, pageH - 8)
  }

  // Save
  const filename = `QC-Report-${(batch.name || 'batch').replace(/\s+/g, '-')}-${format(new Date(), 'yyyyMMdd')}.pdf`
  doc.save(filename)
}
