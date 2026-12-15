import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function formatMoney(val) {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function generateJobInvoicePDF(job, companyName = 'Softcreation Pvt Ltd') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  // Palette: Crisp Corporate Navy + Slate + Muted Teal Accent
  const navy = [15, 23, 42];
  const slate = [71, 85, 105];
  const lightBg = [248, 250, 252];
  const borderGray = [203, 213, 225];
  const accentBlue = [2, 132, 199];
  const dangerRed = [185, 28, 28];

  // Top Accent Bar
  doc.setFillColor(...navy);
  doc.rect(0, 0, pageWidth, 8, 'F');

  // Company Identity (Left)
  let y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...navy);
  doc.text(companyName.toUpperCase(), margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...slate);
  doc.text('Outsourced Hardware Service & Repair Division', margin, y + 15);
  doc.text('Document Type: Official Customer Service Invoice', margin, y + 28);

  // Invoice / Job Metadata Block (Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...accentBlue);
  doc.text(`INVOICE / JOB #${job.job_code}`, pageWidth - margin, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...slate);
  doc.text(`Issued Date: ${new Date().toLocaleDateString()}`, pageWidth - margin, y + 15, { align: 'right' });
  doc.text(`Logged Date: ${new Date(job.created_at).toLocaleDateString()}`, pageWidth - margin, y + 28, { align: 'right' });

  // Divider Line
  y += 42;
  doc.setDrawColor(...borderGray);
  doc.setLineWidth(1);
  doc.line(margin, y, pageWidth - margin, y);

  // Two-Column Summary Cards (Customer Info | Device & Status Info)
  y += 16;
  const cardGap = 14;
  const cardWidth = (contentWidth - cardGap) / 2;
  const cardHeight = 84;

  // Left Card: Customer & Submission
  doc.setFillColor(...lightBg);
  doc.setDrawColor(...borderGray);
  doc.setLineWidth(0.75);
  doc.roundedRect(margin, y, cardWidth, cardHeight, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...slate);
  doc.text('BILL TO / CUSTOMER', margin + 12, y + 16);

  doc.setFontSize(11);
  doc.setTextColor(...navy);
  doc.text(String(job.customer_name || '-'), margin + 12, y + 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...slate);
  doc.text(`Logged By: ${job.submitted_by || '-'}`, margin + 12, y + 51);
  doc.text(`Est. Return Date: ${job.estimated_return_date || 'To be confirmed'}`, margin + 12, y + 66);

  // Right Card: Device Specification & Serial
  const rightX = margin + cardWidth + cardGap;
  doc.setFillColor(...lightBg);
  doc.roundedRect(rightX, y, cardWidth, cardHeight, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...slate);
  doc.text('DEVICE SPECIFICATION', rightX + 12, y + 16);

  doc.setFontSize(11);
  doc.setTextColor(...navy);
  doc.text(`${job.device_type || 'Device'} — ${job.brand_model || '-'}`, rightX + 12, y + 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...slate);
  doc.text(`Serial No: ${job.serial_no || '-'}`, rightX + 12, y + 51);
  doc.text(`Status: ${formatStatusLabel(job.status)}`, rightX + 12, y + 66);

  y += cardHeight + 18;

  // Fault & Service Assessment Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...navy);
  doc.text('1. Fault Diagnosis & Technical Service Notes', margin, y);

  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 9,
      cellPadding: 8,
      textColor: navy,
      lineColor: borderGray,
      lineWidth: 0.5,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 125, fillColor: lightBg, textColor: slate },
      1: { cellWidth: contentWidth - 125 },
    },
    body: [
      ['Reported Issue', job.reported_issue || '-'],
      ['Company Remarks', job.company_notes || 'No additional remarks'],
      ['Technician Findings / Repair Action', job.tech_notes || 'Repair work recorded upon completion'],
    ],
  });

  y = doc.lastAutoTable.finalY + 18;

  // Accessories & Return Accountability Table
  const accessories = Array.isArray(job.accessories) ? job.accessories : [];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...navy);
  doc.text('2. Included Accessories & Handover Verification', margin, y);

  if (accessories.length === 0) {
    autoTable(doc, {
      startY: y + 8,
      margin: { left: margin, right: margin },
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: 8, textColor: slate },
      body: [['Main unit only — no extra accessories or cables were logged with this device.']],
    });
    y = doc.lastAutoTable.finalY + 14;
  } else {
    autoTable(doc, {
      startY: y + 8,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: {
        fillColor: navy,
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
        cellPadding: 7,
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 6.5,
        textColor: navy,
        lineColor: borderGray,
        lineWidth: 0.5,
      },
      head: [['Accessory / Item', 'Sent With Unit', 'Tech Received', 'Return Status']],
      body: accessories.map((item) => {
        let returnStatus = 'Awaiting Return';
        if (job.status === 'returned_closed') {
          returnStatus = item.company_returned ? 'Returned & Verified' : 'MISSING ON RETURN';
        }
        return [
          item.name,
          item.sent ? 'Yes' : 'No',
          item.tech_received ? 'Verified' : 'Pending',
          returnStatus,
        ];
      }),
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 3 && data.cell.raw === 'MISSING ON RETURN') {
          data.cell.styles.textColor = dangerRed;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Billing / Charge Summary Box (Right-Aligned)
  if (y + 90 > pageHeight - 70) {
    doc.addPage();
    y = 48;
  }

  const boxWidth = 230;
  const boxHeight = 68;
  const boxX = pageWidth - margin - boxWidth;

  doc.setFillColor(...lightBg);
  doc.setDrawColor(...navy);
  doc.setLineWidth(1);
  doc.roundedRect(boxX, y, boxWidth, boxHeight, 4, 4, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...slate);
  doc.text('Service & Parts Subtotal', boxX + 14, y + 20);
  doc.text(`LKR ${formatMoney(job.repair_cost)}`, boxX + boxWidth - 14, y + 20, { align: 'right' });

  doc.setDrawColor(...borderGray);
  doc.setLineWidth(0.5);
  doc.line(boxX + 14, y + 30, boxX + boxWidth - 14, y + 30);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...navy);
  doc.text('TOTAL PAYABLE', boxX + 14, y + 50);

  doc.setFontSize(12.5);
  doc.setTextColor(...accentBlue);
  doc.text(`LKR ${formatMoney(job.repair_cost)}`, boxX + boxWidth - 14, y + 50, { align: 'right' });

  // Authorization & Customer Sign-Off Lines
  const footerStart = Math.max(y + boxHeight + 45, pageHeight - 95);
  doc.setDrawColor(...slate);
  doc.setLineWidth(0.75);
  doc.line(margin, footerStart, margin + 185, footerStart);
  doc.line(pageWidth - margin - 185, footerStart, pageWidth - margin, footerStart);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...slate);
  doc.text('Authorized Company Representative', margin, footerStart + 14);
  doc.text('Customer / Receiver Signature & Date', pageWidth - margin - 185, footerStart + 14);

  // Subtle Bottom Footer
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated by RepairNote • Job Reference #${job.job_code} • ${new Date().toLocaleString()}`,
    pageWidth / 2,
    pageHeight - 22,
    { align: 'center' }
  );

  doc.save(`RepairNote_Invoice_Job_${job.job_code}_${(job.customer_name || 'Customer').replace(/\s+/g, '_')}.pdf`);
}

export function generateSummaryReportPDF(jobs, dateFrom, dateTo, companyName = 'Softcreation Pvt Ltd') {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;

  const navy = [15, 23, 42];
  const slate = [71, 85, 105];
  const dangerRed = [185, 28, 28];

  // Header Strip
  doc.setFillColor(...navy);
  doc.rect(0, 0, pageWidth, 62, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(`${companyName.toUpperCase()} — OUTSOURCED REPAIR SUMMARY REPORT`, margin, 26);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const periodLabel = dateFrom || dateTo ? `${dateFrom || 'Beginning'} to ${dateTo || 'Present'}` : 'All Records';
  doc.text(
    `Reporting Period: ${periodLabel}   |   Total Jobs: ${jobs.length}   |   Generated: ${new Date().toLocaleString()}`,
    margin,
    45
  );

  const totalCost = jobs.reduce((sum, j) => sum + Number(j.repair_cost || 0), 0);
  const missingCount = jobs.filter((j) => j.has_missing_return_items).length;

  autoTable(doc, {
    startY: 78,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold',
      cellPadding: 6,
    },
    styles: {
      fontSize: 8,
      cellPadding: 5.5,
      textColor: navy,
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
    },
    head: [
      ['Job #', 'Date Logged', 'Customer', 'Category & Model', 'Serial No', 'Status', 'Accessories', 'Repair Cost (LKR)'],
    ],
    body: jobs.map((j) => [
      `#${j.job_code}`,
      new Date(j.created_at).toLocaleDateString(),
      j.customer_name,
      `${j.device_type} — ${j.brand_model}`,
      j.serial_no,
      formatStatusLabel(j.status),
      j.has_missing_return_items ? 'MISSING ALERT' : 'OK',
      formatMoney(j.repair_cost),
    ]),
    foot: [
      [
        '',
        '',
        '',
        '',
        '',
        `Missing Alerts: ${missingCount}`,
        'GRAND TOTAL:',
        `LKR ${formatMoney(totalCost)}`,
      ],
    ],
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: navy,
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6 && data.cell.raw === 'MISSING ALERT') {
        data.cell.styles.textColor = dangerRed;
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.column.index === 7) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...slate);
  doc.text(`RepairNote Summary Report • ${companyName}`, margin, pageHeight - 18);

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
