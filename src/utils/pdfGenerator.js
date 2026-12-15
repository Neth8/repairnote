import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function generateJobInvoicePDF(job, companyName = 'Softcreation Pvt Ltd') {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 38, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('SERVICE & REPAIR INVOICE', 14, 18);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(`${companyName} • Outsourced Repair Record`, 14, 26);

  // Job Badge on Right
  doc.setTextColor(56, 189, 248);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`JOB #${job.job_code}`, pageWidth - 14, 18, { align: 'right' });

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${new Date().toLocaleDateString()}`, pageWidth - 14, 26, { align: 'right' });

  // Customer & Device Info Box
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Customer & Device Details', 14, 50);

  autoTable(doc, {
    startY: 54,
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    styles: { fontSize: 9.5, cellPadding: 3.5 },
    body: [
      ['Customer Name', job.customer_name || '-', 'Logged Date', new Date(job.created_at).toLocaleDateString()],
      ['Device Type', job.device_type || '-', 'Brand / Model', job.brand_model || '-'],
      ['Serial Number', job.serial_no || '-', 'Current Status', formatStatusLabel(job.status)],
      ['Logged By', job.submitted_by || '-', 'Est. Return Date', job.estimated_return_date || 'N/A'],
    ],
  });

  let currentY = doc.lastAutoTable.finalY + 10;

  // Issue & Technical Notes
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Fault & Service Summary', 14, currentY);

  autoTable(doc, {
    startY: currentY + 4,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 4 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 45, fillColor: [248, 250, 252] } },
    body: [
      ['Reported Issue', job.reported_issue || '-'],
      ['Company Notes', job.company_notes || 'None'],
      ['Technician Notes', job.tech_notes || 'Pending completion notes'],
    ],
  });

  currentY = doc.lastAutoTable.finalY + 10;

  // Accessories Checklist
  const accessories = Array.isArray(job.accessories) ? job.accessories : [];
  if (accessories.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Included Accessories & Return Verification', 14, currentY);

    autoTable(doc, {
      startY: currentY + 4,
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
      styles: { fontSize: 9, cellPadding: 3 },
      head: [['Accessory / Part', 'Sent by Company', 'Received by Tech', 'Returned to Company']],
      body: accessories.map((item) => [
        item.name,
        item.sent ? 'Yes' : 'No',
        item.tech_received ? 'Checked' : 'Pending',
        job.status === 'returned_closed'
          ? item.company_returned
            ? 'Verified Returned'
            : 'MISSING!'
          : 'Not Yet Returned',
      ]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 3 && data.cell.raw === 'MISSING!') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    currentY = doc.lastAutoTable.finalY + 12;
  }

  // Cost Summary Box
  const cost = Number(job.repair_cost || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(pageWidth - 94, currentY, 80, 22, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL REPAIR CHARGE', pageWidth - 90, currentY + 7);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`LKR ${cost}`, pageWidth - 90, currentY + 16);

  // Signatures
  const sigY = Math.max(currentY + 42, 255);
  doc.setDrawColor(148, 163, 184);
  doc.line(14, sigY, 74, sigY);
  doc.line(pageWidth - 74, sigY, pageWidth - 14, sigY);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Company Signature', 14, sigY + 5);
  doc.text('Customer Acceptance Signature', pageWidth - 74, sigY + 5);

  doc.save(`RepairNote_Job_${job.job_code}_${(job.customer_name || 'Customer').replace(/\s+/g, '_')}.pdf`);
}

export function generateSummaryReportPDF(jobs, dateFrom, dateTo) {
  const doc = new jsPDF('landscape');
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('REPAIRNOTE - OUTSOURCED REPAIR SUMMARY REPORT', 14, 13);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  const rangeText = dateFrom || dateTo ? `Period: ${dateFrom || 'Start'} to ${dateTo || 'Present'}` : 'All Recorded Jobs';
  doc.text(`${rangeText}  |  Total Jobs: ${jobs.length}  |  Generated: ${new Date().toLocaleString()}`, 14, 21);

  const totalCost = jobs.reduce((sum, j) => sum + Number(j.repair_cost || 0), 0);

  autoTable(doc, {
    startY: 34,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.5 },
    head: [['Job #', 'Date', 'Customer', 'Device / Model', 'Serial No', 'Status', 'Missing Items', 'Repair Cost (LKR)']],
    body: jobs.map((j) => [
      `#${j.job_code}`,
      new Date(j.created_at).toLocaleDateString(),
      j.customer_name,
      `${j.device_type} - ${j.brand_model}`,
      j.serial_no,
      formatStatusLabel(j.status),
      j.has_missing_return_items ? 'YES (ALERT)' : 'OK',
      Number(j.repair_cost || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }),
    ]),
    foot: [[
      '', '', '', '', '', '', 'TOTAL:',
      totalCost.toLocaleString('en-US', { minimumFractionDigits: 2 })
    ]],
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6 && data.cell.raw === 'YES (ALERT)') {
        data.cell.styles.textColor = [220, 38, 38];
        data.cell.styles.fontStyle = 'bold';
      }
    }
  });

  doc.save(`RepairNote_Summary_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function formatStatusLabel(status) {
  const map = {
    pending: 'Pending Acceptance',
    accepted: 'Accepted by Tech',
    received_by_tech: 'With Technician',
    repair_done: 'Repair Completed',
    returned_closed: 'Returned & Closed',
  };
  return map[status] || status;
}
