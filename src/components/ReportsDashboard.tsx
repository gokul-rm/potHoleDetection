import React, { useState, useEffect, useMemo } from 'react';
import { Pothole } from '../types';
import { fetchPotholes } from '../api';
import { authorityTypes } from '../staticData';
import { Button, Spinner, RoadIcon, DownloadIcon, CalendarIcon, ShieldCheckIcon, AlertTriangleIcon, SettingsIcon, ArrowLeftIcon } from './ui';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface ReportsDashboardProps {
  onLogout: () => void;
  theme: string;
  toggleTheme: () => void;
  onBack: () => void;
  authorityOrg: string;
  authorityDistrict: string;
}

const StatCard = ({ title, value, icon: Icon }: { title: string; value: string | number; icon: React.FC<{ className?: string }> }) => (
    <div className="bg-card p-6 rounded-lg border border-border shadow-sm flex items-center gap-4">
        <div className="p-3 bg-primary/10 rounded-full">
            <Icon className="w-6 h-6 text-primary" />
        </div>
        <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold">{value}</p>
        </div>
    </div>
);

export const ReportsDashboard: React.FC<ReportsDashboardProps> = ({ onLogout, theme, toggleTheme, onBack, authorityOrg, authorityDistrict }) => {
    const [potholes, setPotholes] = useState<Pothole[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [dateRange, setDateRange] = useState({
        start: new Date(new Date().setFullYear(new Date().getFullYear() - 1)).toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0],
    });

    useEffect(() => {
        (async () => {
            setIsLoading(true);
            const data = await fetchPotholes();
            setPotholes(data);
            setIsLoading(false);
        })();
    }, []);

    const { filteredOpenPotholes, filteredInProgressPotholes, filteredFixedPotholes } = useMemo(() => {
        const startDate = new Date(dateRange.start);
        const endDate = new Date(dateRange.end);
        
        const open: Pothole[] = [];
        const inProgress: Pothole[] = [];
        const fixed: Pothole[] = [];

        potholes.forEach(p => {
            if (p.status === 'Fixed' && p.fixed_date) {
                 const fixedDate = new Date(p.fixed_date);
                 if (fixedDate >= startDate && fixedDate <= endDate) {
                    fixed.push(p);
                 }
            } else if (p.status === 'Open' || p.status === 'In Progress') {
                 const detectedDate = new Date(p.detected_date);
                 if(detectedDate >= startDate && detectedDate <= endDate) {
                    if (p.status === 'Open') open.push(p);
                    else inProgress.push(p);
                 }
            }
        });

        return { 
            filteredOpenPotholes: open, 
            filteredInProgressPotholes: inProgress, 
            filteredFixedPotholes: fixed 
        };
    }, [potholes, dateRange]);


    const stats = useMemo(() => {
        const totalFixed = filteredFixedPotholes.length;
        const totalOpen = filteredOpenPotholes.length;
        const totalInProgress = filteredInProgressPotholes.length;

        if (totalFixed === 0) {
            return { totalFixed, totalOpen, totalInProgress, avgFixTime: 'N/A' };
        }

        const totalFixTime = filteredFixedPotholes.reduce((acc, p) => {
            const detected = new Date(p.detected_date);
            const fixed = new Date(p.fixed_date!);
            const diffTime = Math.abs(fixed.getTime() - detected.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            return acc + diffDays;
        }, 0);

        const avgFixTime = (totalFixTime / totalFixed).toFixed(1);

        return { totalFixed, totalOpen, totalInProgress, avgFixTime };
    }, [filteredFixedPotholes, filteredOpenPotholes, filteredInProgressPotholes]);

    const handleDownloadPDF = () => {
        const doc = new jsPDF();
        const getAuthorityName = (key: string) => authorityTypes.find(a => a.key === key)?.name || key;
        const pageHeight = doc.internal.pageSize.getHeight();
        let finalY = 0;

        // Header
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text("GOVERNMENT OF TAMIL NADU", doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });
        doc.setFontSize(14);
        doc.setFont('helvetica', 'normal');
        doc.text("HIGHWAYS DEPARTMENT", doc.internal.pageSize.getWidth() / 2, 28, { align: 'center' });
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text("Namma Road - Official Pothole Status Report", doc.internal.pageSize.getWidth() / 2, 40, { align: 'center' });

        // Report Info
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Report Generated On: ${new Date().toLocaleString()}`, 14, 55);
        doc.text(`Date Range: From ${dateRange.start} to ${dateRange.end}`, 14, 60);

        // Summary Stats Table
        autoTable(doc, {
            startY: 65,
            head: [['Status', 'Total Count']],
            body: [
                ['Open', stats.totalOpen],
                ['In Progress', stats.totalInProgress],
                ['Fixed', stats.totalFixed]
            ],
            theme: 'grid',
            styles: { fontSize: 10, cellPadding: 2 },
            headStyles: { fillColor: [22, 160, 133], textColor: 255 },
            tableWidth: 'wrap',
            margin: { left: 14 }
        });
        
        finalY = (doc as any).lastAutoTable.finalY;

        const addSectionTable = (title: string, headers: string[], data: any[][], startY: number) => {
            let currentY = startY;
            if (currentY > pageHeight - 60) {
                doc.addPage();
                currentY = 20;
            }

            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text(title, 14, currentY);
            currentY += 8;

            if (data.length > 0) {
                autoTable(doc, {
                    startY: currentY,
                    head: [headers],
                    body: data,
                    theme: 'striped',
                    headStyles: { fillColor: [41, 128, 185], textColor: 255 },
                    styles: { fontSize: 8, cellPadding: 1.5, overflow: 'linebreak' },
                    columnStyles: { 4: { cellWidth: 35 }, 5: { cellWidth: 35 } }, // Road Name & Authority
                    didDrawPage: (data) => {
                        const pageCount = (doc as any).internal.getNumberOfPages();
                        doc.setFontSize(8);
                        doc.text('Page ' + String(data.pageNumber) + ' of ' + pageCount, data.settings.margin.left, pageHeight - 10);
                    }
                });
                return (doc as any).lastAutoTable.finalY;
            } else {
                doc.setFontSize(10);
                doc.setFont('helvetica', 'italic');
                doc.text("No potholes found in this category for the selected date range.", 14, currentY);
                return currentY + 10;
            }
        };
        
        finalY += 15;

        // Table for Open Potholes
        const openHeaders = ["ID", "Detected", "District", "Area", "Road Name", "Authority", "Danger"];
        const openData = filteredOpenPotholes.map(p => [p.id, p.detected_date, p.district, p.area, p.roadName, getAuthorityName(p.authority), p.danger_level]);
        finalY = addSectionTable("--- PENDING POTHOLES (STATUS: OPEN) ---", openHeaders, openData, finalY);

        finalY += 15;

        // Table for In Progress Potholes
        const progressHeaders = ["ID", "Detected", "District", "Area", "Road Name", "Authority", "Danger"];
        const progressData = filteredInProgressPotholes.map(p => [p.id, p.detected_date, p.district, p.area, p.roadName, getAuthorityName(p.authority), p.danger_level]);
        finalY = addSectionTable("--- PENDING POTHOLES (STATUS: IN PROGRESS) ---", progressHeaders, progressData, finalY);

        finalY += 15;
        
        // Table for Fixed Potholes
        const fixedHeaders = ["ID", "Detected", "Fixed", "Days to Fix", "District", "Area", "Road Name", "Fixed By"];
        const fixedData = filteredFixedPotholes.map(p => {
            const detected = new Date(p.detected_date);
            const fixed = new Date(p.fixed_date!);
            const diffTime = Math.abs(fixed.getTime() - detected.getTime());
            const daysToFix = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            return [p.id, p.detected_date, p.fixed_date, daysToFix, p.district, p.area, p.roadName, p.fixed_by || 'N/A'];
        });
        finalY = addSectionTable("--- COMPLETED POTHOLES (STATUS: FIXED) ---", fixedHeaders, fixedData, finalY);

        // Add Generated By section
        if (finalY > pageHeight - 60) {
            doc.addPage();
            finalY = 30;
        } else {
            finalY += 30;
        }

        const generatorAuthorityName = getAuthorityName(authorityOrg);
        const rightMargin = doc.internal.pageSize.getWidth() - 14;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text("Report Generated By:", rightMargin, finalY, { align: 'right' });
        finalY += 10;
        doc.text("________________________", rightMargin, finalY, { align: 'right' });
        finalY += 5;
        doc.setFont('helvetica', 'bold');
        doc.text(`(Authorised Signatory)`, rightMargin, finalY, { align: 'right' });
        finalY += 5;
        doc.setFont('helvetica', 'normal');
        doc.text(`${generatorAuthorityName}`, rightMargin, finalY, { align: 'right' });
        finalY += 5;
        doc.text(`${authorityDistrict} District`, rightMargin, finalY, { align: 'right' });

        // Add End of Report
        let endOfReportY = finalY + 20;
        if (endOfReportY > pageHeight - 20) {
            doc.addPage();
            endOfReportY = 30;
        }
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text("*** END OF REPORT ***", doc.internal.pageSize.getWidth() / 2, endOfReportY, { align: 'center' });


        doc.save(`NammaRoad_Report_${dateRange.start}_to_${dateRange.end}.pdf`);
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-background">
                <Spinner className="w-12 h-12" />
                <p className="mt-4 text-muted-foreground">Loading Report Data...</p>
            </div>
        );
    }
    
    return (
        <div className="min-h-screen bg-secondary/50 dark:bg-dark-secondary/50">
             <header className="bg-card border-b border-border p-4 flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center">
                    <RoadIcon className="w-8 h-8 text-primary" />
                    <h1 className="ml-2 text-xl font-bold">Namma Road - Admin Reports</h1>
                </div>
                <div className="flex items-center gap-2">
                    <Button onClick={onBack} className="text-sm bg-secondary text-secondary-foreground hover:bg-secondary/80">
                        <ArrowLeftIcon className="w-4 h-4 mr-2" />
                        Back to Dashboard
                    </Button>
                    <button onClick={toggleTheme} className="p-2 rounded-full hover:bg-accent text-xl">{theme === 'light' ? '🌙' : '☀️'}</button>
                    <Button onClick={onLogout} className="text-sm">Logout</Button>
                </div>
            </header>
            <main className="p-4 sm:p-6 lg:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                    <div>
                        <h2 className="text-3xl font-bold">Performance Report</h2>
                        <p className="text-muted-foreground">Analysis of pothole repair operations.</p>
                    </div>
                     <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <label htmlFor="startDate" className="text-sm font-medium">From:</label>
                            <input type="date" id="startDate" value={dateRange.start} onChange={e => setDateRange(prev => ({...prev, start: e.target.value}))} className="bg-card border border-border rounded-md px-2 py-1.5 text-sm"/>
                        </div>
                        <div className="flex items-center gap-2">
                            <label htmlFor="endDate" className="text-sm font-medium">To:</label>
                            <input type="date" id="endDate" value={dateRange.end} onChange={e => setDateRange(prev => ({...prev, end: e.target.value}))} className="bg-card border border-border rounded-md px-2 py-1.5 text-sm"/>
                        </div>
                        <Button onClick={handleDownloadPDF} disabled={potholes.length === 0}>
                            <DownloadIcon className="w-4 h-4 mr-2" />
                            Download PDF
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
                    <StatCard title="Total Potholes Fixed" value={stats.totalFixed} icon={ShieldCheckIcon} />
                    <StatCard title="Currently Open Potholes" value={stats.totalOpen} icon={AlertTriangleIcon} />
                    <StatCard title="Potholes In Progress" value={stats.totalInProgress} icon={SettingsIcon} />
                    <StatCard title="Average Repair Time (Days)" value={stats.avgFixTime} icon={CalendarIcon} />
                </div>
            </main>
        </div>
    );
};