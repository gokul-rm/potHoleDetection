import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Pothole, UserRole } from '../types';
import { fetchPotholes, updatePotholeStatus, markPotholeAsFixed } from '../api';
import { authorityTypes, districtCoordinates } from '../staticData';
import { Button, Spinner, RoadIcon, ArrowLeftIcon, SearchIcon, GridIcon, ListIcon, DirectionsIcon, XIcon, InfoIcon, AlertTriangleIcon, CalendarIcon, UserCircleIcon, MapPinIcon, LocateFixedIcon, MapIcon, ShieldCheckIcon, MessageSquareIcon, SettingsIcon, LogOutIcon, MenuIcon } from './ui';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import { FeedbackModal } from './FeedbackModal';
import { SettingsModal } from './SettingsModal';


interface DashboardProps {
  userRole: UserRole;
  authorityOrg: string | null;
  authorityDistrict: string | null;
  onLogout: () => void;
  theme: string;
  toggleTheme: () => void;
  onNavigateToReports: () => void;
}

const getStatusColor = (status: Pothole['status']) => {
    switch (status) {
        case 'Open': return 'bg-red-500 border-red-600 dark:border-red-400';
        case 'In Progress': return 'bg-yellow-500 border-yellow-600 dark:border-yellow-400';
        case 'Fixed': return 'bg-green-500 border-green-600 dark:border-green-400';
        default: return 'bg-gray-500 border-gray-600 dark:border-gray-400';
    }
};

const getDangerColor = (level: number) => {
    if (level <= 2) return '#2ECC71'; // Green
    if (level === 3) return '#F1C40F'; // Yellow
    if (level >= 4) return '#E74C3C'; // Red
    return '#7F8C8D'; // Grey
};

const getDangerInfo = (level: number) => {
    const color = getDangerColor(level);
    if (level <= 2) return { label: 'Low', color };
    if (level === 3) return { label: 'Medium', color };
    if (level >= 4) return { label: 'High', color };
    return { label: 'Unknown', color };
};


// --- Image Modal for full-screen view with details ---
const ImageModal = ({ pothole, onClose, onNavigate, userRole }: { pothole: Pothole | null; onClose: () => void; onNavigate: (pothole: Pothole) => void; userRole: UserRole; }) => {
    if (!pothole) return null;

    const DangerIndicator = ({ level }: { level: number }) => {
        const { label, color } = getDangerInfo(level);
        return (
            <div className="flex items-center gap-1.5">
                {[...Array(5)].map((_, i) => (
                    <div 
                        key={i} 
                        className={`w-3.5 h-3.5 rounded-full ${i >= level ? 'bg-muted' : ''}`} 
                        style={ i < level ? { backgroundColor: getDangerColor(level) } : {} }
                    ></div>
                ))}
                <span className="ml-2 font-bold text-lg" style={{color}}>{label}</span>
            </div>
        );
    };

    const details = [
        { icon: InfoIcon, label: "Status", component: <span className={`px-3 py-1 text-xs font-bold text-white rounded-full ${getStatusColor(pothole.status)}`}>{pothole.status}</span> },
        pothole.status === 'Fixed' && pothole.fixed_by ? { icon: ShieldCheckIcon, label: "Fixed By (Signature)", value: pothole.fixed_by } : null,
        { icon: AlertTriangleIcon, label: "Danger Level", component: <DangerIndicator level={pothole.danger_level} /> },
        { icon: CalendarIcon, label: "Detected On", value: pothole.detected_date },
        pothole.reported_by ? { icon: UserCircleIcon, label: "Source", value: <span className="capitalize">{pothole.reported_by}</span> } : null,
        { icon: MapPinIcon, label: "Coordinates", value: `${pothole.lat.toFixed(4)}, ${pothole.lng.toFixed(4)}` }
    ].filter(Boolean) as { icon: React.FC<{className?: string}>, label: string, value?: string | React.ReactNode, component?: React.ReactNode }[];


    return (
        <div 
            className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 transition-opacity duration-300 z-[5000]"
            style={{ animation: 'fadeIn 0.3s ease-out' }}
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Pothole details"
        >
            <div 
                className="bg-card rounded-lg shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col md:flex-row overflow-hidden"
                onClick={(e) => e.stopPropagation()}
                style={{ animation: 'scaleUp 0.3s ease-out' }}
            >
                <div className="w-full md:w-3/5 bg-black/10 flex items-center justify-center overflow-hidden">
                    {pothole.status === 'Fixed' && pothole.fixed_image ? (
                        <div className="flex w-full h-full">
                            <div className="w-1/2 relative group border-r border-border">
                                <img src={pothole.image} alt="Pothole before fix" className="w-full h-full object-cover"/>
                                <div className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">BEFORE</div>
                            </div>
                            <div className="w-1/2 relative group">
                                <img src={pothole.fixed_image} alt="Pothole after fix" className="w-full h-full object-cover"/>
                                <div className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">AFTER</div>
                            </div>
                        </div>
                    ) : (
                        <img 
                            src={pothole.image} 
                            alt={`Pothole at ${pothole.roadName}`}
                            className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                        />
                    )}
                </div>
                <div className="w-full md:w-2/5 p-6 flex flex-col relative">
                    <button 
                        onClick={onClose} 
                        className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition z-10 p-1 rounded-full hover:bg-accent"
                        aria-label="Close image view"
                    >
                        <XIcon className="w-6 h-6" />
                    </button>
                    
                    <div className="pr-8">
                        <h2 className="text-2xl font-bold leading-tight text-primary">{pothole.roadName}</h2>
                        <p className="text-base text-muted-foreground">{pothole.area}, {pothole.district}</p>
                    </div>

                    <div className="flex-grow space-y-4 pt-4 overflow-y-auto">
                        {details.map((item, index) => (
                            <div key={index} className="flex items-start gap-3">
                                <item.icon className="w-5 h-5 mt-1 text-primary flex-shrink-0" />
                                <div className="flex-grow">
                                    <p className="font-semibold text-muted-foreground text-sm">{item.label}</p>
                                    <div className="text-foreground font-medium text-base">{item.component || item.value}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                    
                    <div className="pt-4 border-t border-border mt-auto flex-shrink-0 flex items-center justify-between">
                         <p className="text-xs text-muted-foreground">Pothole ID: {pothole.id}</p>
                         {userRole === UserRole.CITIZEN && (
                             <Button onClick={() => onNavigate(pothole)} className="py-1.5 px-3 text-sm">
                                <MapIcon className="w-4 h-4 mr-2" />
                                Navigate on Map
                             </Button>
                         )}
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- Fix Pothole Modal ---
const FixPotholeModal = ({ pothole, onClose, onSubmit }: { pothole: Pothole | null; onClose: () => void; onSubmit: (id: number, image: string, fixerName: string) => Promise<void>; }) => {
    const [uploadedImage, setUploadedImage] = useState<string | null>(null);
    const [fixerName, setFixerName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (pothole) {
            setUploadedImage(null);
            setFixerName('');
            setIsSubmitting(false);
            setError(null);
        }
    }, [pothole]);

    if (!pothole) return null;

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) { // 2MB limit
                setError("File size should not exceed 2MB.");
                return;
            }
            const reader = new FileReader();
            reader.onloadend = () => {
                setUploadedImage(reader.result as string);
                setError(null);
            };
            reader.onerror = () => {
                setError("Failed to read the file.");
            };
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async () => {
        if (!uploadedImage) {
            setError("Please upload an image of the fixed pothole.");
            return;
        }
        if (!fixerName.trim()) {
            setError("Please enter your name or official ID.");
            return;
        }
        setIsSubmitting(true);
        setError(null);
        try {
            await onSubmit(pothole.id, uploadedImage, fixerName.trim());
        } catch (e: any) {
            setError(e.message || "Failed to submit the fix. Please try again.");
            setIsSubmitting(false);
        }
    };

    return (
        <div 
            className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 transition-opacity duration-300 z-[6000]"
            style={{ animation: 'fadeIn 0.2s ease-out' }}
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="fix-pothole-title"
        >
            <div 
                className="bg-card rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
                style={{ animation: 'scaleUp 0.2s ease-out' }}
            >
                <div className="p-4 border-b border-border flex items-center justify-between">
                    <h2 id="fix-pothole-title" className="text-xl font-bold text-primary">Mark Pothole as Fixed</h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground" aria-label="Close">
                        <XIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="text-center">
                            <h3 className="font-semibold mb-2 text-muted-foreground">Before</h3>
                            <img src={pothole.image} alt="Pothole before fix" className="w-full rounded-md aspect-video object-cover border border-border"/>
                            <p className="text-sm font-semibold mt-2">{pothole.roadName}</p>
                            <p className="text-xs text-muted-foreground">{pothole.area}</p>
                        </div>
                        <div className="text-center">
                            <h3 className="font-semibold mb-2 text-muted-foreground">After</h3>
                            <div className="w-full aspect-video bg-muted rounded-md border border-border flex items-center justify-center overflow-hidden">
                                {uploadedImage ? (
                                    <img src={uploadedImage} alt="Preview of fixed pothole" className="w-full h-full object-cover"/>
                                ) : (
                                    <p className="text-sm text-muted-foreground p-4">Please upload an image</p>
                                )}
                            </div>
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden"/>
                            <Button onClick={() => fileInputRef.current?.click()} className="w-full mt-2 bg-secondary text-secondary-foreground hover:bg-secondary/80">
                                {uploadedImage ? 'Change Image' : 'Upload Image'}
                            </Button>
                        </div>
                    </div>
                     <div className="mt-4">
                        <label htmlFor="fixerName" className="block text-sm font-medium text-muted-foreground">Your Name / ID (Signature)</label>
                        <input 
                            type="text" 
                            id="fixerName"
                            value={fixerName}
                            onChange={(e) => setFixerName(e.target.value)}
                            className="mt-1 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                            placeholder="e.g., S. Murugan, AE"
                        />
                    </div>
                    {error && <p className="text-red-500 text-sm text-center pt-4">{error}</p>}
                </div>
                <div className="px-6 py-4 bg-secondary/50 border-t border-border flex justify-end gap-3">
                    <Button onClick={onClose} className="bg-secondary text-secondary-foreground hover:bg-secondary/80">Cancel</Button>
                    <Button onClick={handleSubmit} disabled={!uploadedImage || !fixerName.trim() || isSubmitting}>
                        {isSubmitting && <Spinner className="mr-2 h-4 w-4"/>}
                        Submit Fix
                    </Button>
                </div>
            </div>
        </div>
    );
};

const MapController = ({ setMap }: { setMap: (map: L.Map) => void }) => {
    const map = useMap();
    useEffect(() => {
        setMap(map);
    }, [map, setMap]);
    return null;
};

// --- Pothole Detail Sidebar ---
const PotholeDetailSidebar = ({ pothole, onClose, onImageClick, onNavigate, userRole }: { pothole: Pothole | null, onClose: () => void, onImageClick: (pothole: Pothole) => void, onNavigate: (pothole: Pothole) => void, userRole: UserRole }) => {
    const isOpen = !!pothole;

    const DangerIndicator = ({ level }: { level: number }) => (
        <div className="flex items-center gap-1">
            {[...Array(5)].map((_, i) => (
                <div 
                    key={i} 
                    className={`w-3 h-3 rounded-full ${i >= level ? 'bg-muted' : ''}`} 
                    style={ i < level ? { backgroundColor: getDangerColor(level) } : {} }
                ></div>
            ))}
        </div>
    );
    
    const details = useMemo(() => {
        if (!pothole) return [];
        const { label: dangerLabel, color: dangerColor } = getDangerInfo(pothole.danger_level);
        return [
            { label: "Status", component: <span className={`w-fit px-2 py-0.5 text-xs font-bold text-white rounded-full ${getStatusColor(pothole.status)}`}>{pothole.status}</span> },
            { label: "Danger Level", component: <div className="flex items-center gap-2 font-bold" style={{color: dangerColor}}><DangerIndicator level={pothole.danger_level} /><span>{dangerLabel}</span></div> },
            { label: "Detected On", value: pothole.detected_date },
            { label: "Source", value: <span className="capitalize">{pothole.reported_by || 'Authority'}</span> },
            pothole.status === 'Fixed' && pothole.fixed_by ? { label: "Fixed By", value: pothole.fixed_by } : null,
        ].filter(Boolean);
    }, [pothole]);

    return (
        <div className={`absolute top-0 right-0 h-full bg-card shadow-2xl z-[1001] w-full max-w-sm transform transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'} border-l border-border`}>
            {pothole && (
                <div className="flex flex-col h-full">
                    <div className="p-4 border-b border-border flex items-center justify-between">
                        <h2 className="text-xl font-bold text-primary">Pothole Details</h2>
                        <button onClick={onClose} className="p-1 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground" aria-label="Close details">
                            <XIcon className="w-6 h-6" />
                        </button>
                    </div>
                    <div className="flex-grow overflow-y-auto">
                        <img 
                            src={pothole.image} 
                            alt={`Pothole at ${pothole.roadName}`} 
                            className="w-full h-48 object-cover cursor-pointer"
                            onClick={() => onImageClick(pothole)}
                        />
                        <div className="p-4 space-y-4">
                            <div>
                                <h3 className="text-lg font-semibold">{pothole.roadName}</h3>
                                <p className="text-muted-foreground">{pothole.area}, {pothole.district}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-sm">
                                {details.map((item, index) => (
                                    <div key={index} className="flex flex-col">
                                        <span className="text-muted-foreground">{item.label}</span>
                                        <div className="font-medium">{item.value || item.component}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                     <div className="p-4 border-t border-border mt-auto flex-shrink-0 grid grid-cols-2 gap-3">
                        <Button onClick={() => onNavigate(pothole)} className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/80">
                            <MapIcon className="w-4 h-4 mr-2" />
                            {userRole === UserRole.CITIZEN ? 'Focus Map' : 'Locate on Map'}
                        </Button>
                        <Button onClick={() => onImageClick(pothole)} className="w-full">
                            View Image
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

const createPotholeIcon = (level: number, isSelected: boolean, theme: string): L.DivIcon => {
    const color = getDangerColor(level);
    const strokeColor = theme === 'dark' ? 'hsl(210 40% 98%)' : 'hsl(222.2 84% 4.9%)';
    const iconSize = isSelected ? 38 : 30;
    const strokeWidth = isSelected ? 2.5 : 1.5;

    const iconHtml = `
      <div class="leaflet-pothole-marker" style="width:${iconSize}px; height:${iconSize}px;">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24" style="filter: drop-shadow(0 2px 3px rgba(0,0,0,0.4)); transition: all 0.2s ease-in-out;">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" fill="${color}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />
          <circle cx="12" cy="10" r="3" fill="${strokeColor}" />
        </svg>
      </div>`;
    
    return L.divIcon({
        html: iconHtml,
        className: '',
        iconSize: [iconSize, iconSize],
        iconAnchor: [iconSize / 2, iconSize],
    });
};

// --- Citizen Route Planner Component ---
const RoutePlanner = ({ potholes, onPotholeSelect, selectedPothole, setMap, theme }: { potholes: Pothole[], onPotholeSelect: (pothole: Pothole) => void, selectedPothole: Pothole | null, setMap: (map: L.Map) => void, theme: string }) => {
    const [areaSearch, setAreaSearch] = useState('');
    const [map, setLocalMap] = useState<L.Map | null>(null);

    useEffect(() => {
      if(map) setMap(map);
    }, [map, setMap]);

    const tnCenter: [number, number] = [11.0, 78.5];
    const tnBounds: L.LatLngBoundsExpression = [[8.0, 77.0], [13.6, 80.4]];
    
    const legendItems = useMemo(() => [
        { label: 'High', color: getDangerColor(5) },
        { label: 'Medium', color: getDangerColor(3) },
        { label: 'Low', color: getDangerColor(2) },
    ], []);
    
    const potholeIcons = useMemo(() => {
        const icons: { [key: string]: L.DivIcon } = {};
        for (let level = 1; level <= 5; level++) {
            [false, true].forEach(isSelected => {
                icons[`${level}-${isSelected}`] = createPotholeIcon(level, isSelected, theme);
            });
        }
        return icons;
    }, [theme]);
    
    const handleAreaSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (!areaSearch) return;
        const query = areaSearch.toLowerCase();
        const target = potholes.find(p => p.district.toLowerCase().includes(query) || p.area.toLowerCase().includes(query));
        if (target) {
            onPotholeSelect(target);
        } else {
            alert("Area not found. Please try a different district or area name.");
        }
    };

    return (
        <div className="h-[calc(100vh-12rem)] w-full rounded-lg border border-border overflow-hidden shadow-lg relative">
            <MapContainer center={tnCenter} zoom={7} scrollWheelZoom={true} style={{ height: '100%', width: '100%' }} maxBounds={tnBounds} minZoom={7}>
                <MapController setMap={setLocalMap} />
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {potholes.map(pothole => (
                    <Marker 
                        key={pothole.id} 
                        position={[pothole.lat, pothole.lng]} 
                        icon={potholeIcons[`${pothole.danger_level}-${selectedPothole?.id === pothole.id}`]}
                        eventHandlers={{ click: () => onPotholeSelect(pothole) }}
                    />
                ))}
            </MapContainer>
            
            <div className="absolute top-4 left-4 z-[1000] w-full max-w-sm bg-card/95 border border-border rounded-lg shadow-xl backdrop-blur-md overflow-hidden transition-all duration-300">
                <div className="p-4">
                    <form onSubmit={handleAreaSearch} className="flex gap-2">
                        <input 
                            type="text" 
                            value={areaSearch}
                            onChange={e => setAreaSearch(e.target.value)}
                            placeholder="Enter district or area to find..."
                            className="flex-grow bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                        />
                        <Button type="submit" className="px-4"><SearchIcon className="w-5 h-5"/></Button>
                    </form>
                </div>
            </div>
             <div className="absolute bottom-4 right-4 z-[1000] p-2 bg-card/95 border border-border rounded-lg shadow-xl backdrop-blur-md">
                <div className="flex items-center gap-3">
                    <span className="font-semibold text-sm mr-2">Danger Level:</span>
                    {legendItems.map(item => (
                        <div key={item.label} className="flex items-center gap-1.5" title={item.label}>
                           <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: item.color }}></div>
                           <span className="text-xs font-medium text-foreground">{item.label}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

// --- New Authority Dashboard View ---
const AuthorityView = ({ potholes, onSelectPothole, onUpdateStatus, onFixPothole, selectedPothole, authorityOrg, authorityDistrict, theme, view, onBackToList, setMap }: { potholes: Pothole[], onSelectPothole: (pothole: Pothole) => void, onUpdateStatus: (id: number, status: Pothole['status']) => void, onFixPothole: (pothole: Pothole) => void, selectedPothole: Pothole | null, authorityOrg: string, authorityDistrict: string, theme: string, view: 'list' | 'map', onBackToList: () => void, setMap: (map: L.Map) => void }) => {
    const [listView, setListView] = useState<'list' | 'grid'>('list');
    
    const authorityName = useMemo(() => authorityTypes.find(a => a.key === authorityOrg)?.name || authorityOrg, [authorityOrg]);
    const districtConfig = useMemo(() => districtCoordinates[authorityDistrict] || { center: [11.0, 78.5] as L.LatLngTuple, zoom: 7 }, [authorityDistrict]);

    const { potholesByArea, sortedAreas, totalPending } = useMemo(() => {
        const pendingPotholes = potholes.filter(p => p.authority === authorityOrg && p.district === authorityDistrict && p.status !== 'Fixed');
        
        const grouped = pendingPotholes.reduce((acc, pothole) => {
          const area = pothole.area || 'Unspecified Area';
          if (!acc[area]) acc[area] = [];
          acc[area].push(pothole);
          return acc;
        }, {} as Record<string, Pothole[]>);

        Object.values(grouped).forEach(group => group.sort((a, b) => new Date(b.detected_date).getTime() - new Date(a.detected_date).getTime()));
        
        return {
            potholesByArea: grouped,
            sortedAreas: Object.keys(grouped).sort(),
            totalPending: pendingPotholes.length,
        };
    }, [potholes, authorityOrg, authorityDistrict]);
    
    const potholeIcons = useMemo(() => {
        const icons: { [key: string]: L.DivIcon } = {};
        for (let level = 1; level <= 5; level++) {
            [false, true].forEach(isSelected => {
                icons[`${level}-${isSelected}`] = createPotholeIcon(level, isSelected, theme);
            });
        }
        return icons;
    }, [theme]);

    if (view === 'map' && selectedPothole) {
        return (
            <div className="h-full w-full rounded-lg border border-border overflow-hidden shadow-lg relative animate-fadeInUp">
                 <Button onClick={onBackToList} className="absolute top-4 left-4 z-[1000] bg-card hover:bg-accent shadow-lg">
                    <ArrowLeftIcon className="w-4 h-4 mr-2" />
                    Back to List
                </Button>
                <MapContainer center={[selectedPothole.lat, selectedPothole.lng]} zoom={16} scrollWheelZoom={true} style={{ height: '100%', width: '100%' }}>
                    <MapController setMap={setMap} />
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    {Object.values(potholesByArea).flat().map(pothole => (
                         <Marker 
                            key={pothole.id} 
                            position={[pothole.lat, pothole.lng]} 
                            icon={potholeIcons[`${pothole.danger_level}-${selectedPothole?.id === pothole.id}`]}
                            eventHandlers={{ click: () => onSelectPothole(pothole) }}
                        />
                    ))}
                </MapContainer>
            </div>
        );
    }

    return (
        <div className="bg-card rounded-lg border border-border shadow-lg flex flex-col h-full overflow-hidden animate-fadeInUp">
            <div className="p-3 border-b border-border">
                <h2 className="text-lg font-bold text-primary">Pending Potholes ({totalPending})</h2>
                <p className="text-sm text-muted-foreground">{authorityDistrict} - {authorityName}</p>
                <div className="mt-2 flex items-center justify-end">
                    <div className="flex items-center gap-1 p-1 bg-secondary rounded-lg">
                        <button onClick={() => setListView('list')} className={`px-2.5 py-1 text-sm font-semibold rounded-md transition-colors ${listView === 'list' ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground hover:bg-background/70'}`}><ListIcon className="w-5 h-5"/></button>
                        <button onClick={() => setListView('grid')} className={`px-2.5 py-1 text-sm font-semibold rounded-md transition-colors ${listView === 'grid' ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground hover:bg-background/70'}`}><GridIcon className="w-5 h-5"/></button>
                    </div>
                </div>
            </div>
            <div className="flex-grow overflow-y-auto p-2 space-y-3">
                {totalPending > 0 ? (
                    sortedAreas.map(area => (
                        <div key={area}>
                            <h3 className="font-bold text-muted-foreground px-2 py-1 sticky top-0 bg-card/80 backdrop-blur-sm">{area} ({potholesByArea[area].length})</h3>
                            {listView === 'grid' ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 p-1">
                                {potholesByArea[area].map(p => {
                                    const { label: dangerLabel, color: dangerColor } = getDangerInfo(p.danger_level);
                                    return (
                                    <div key={p.id} onClick={() => onSelectPothole(p)} className={`rounded-lg border overflow-hidden cursor-pointer group transition-all ${selectedPothole?.id === p.id ? 'border-primary shadow-md' : 'border-border hover:shadow-lg'}`}>
                                        <img src={p.image} alt={p.roadName} className="h-24 w-full object-cover"/>
                                        <div className="p-2 text-sm">
                                            <p className="font-semibold truncate">{p.roadName}</p>
                                            <div className="flex items-center justify-between mt-1">
                                                <div className="flex items-center px-1.5 py-0.5 rounded-full text-xs" style={{backgroundColor: `${dangerColor}20`, color: dangerColor}}>{dangerLabel}</div>
                                                <span className={`px-1.5 py-0.5 text-xs font-bold text-white rounded-full ${getStatusColor(p.status)}`}>{p.status}</span>
                                            </div>
                                        </div>
                                    </div>
                                    );
                                })}
                                </div>
                            ) : (
                                <div className="space-y-1 p-1">
                                {potholesByArea[area].map(pothole => {
                                    const { label: dangerLabel, color: dangerColor } = getDangerInfo(pothole.danger_level);
                                    return (
                                    <div key={pothole.id} onClick={() => onSelectPothole(pothole)} className={`p-2 border-b border-border cursor-pointer hover:bg-accent rounded-md ${selectedPothole?.id === pothole.id ? 'bg-accent' : ''}`}>
                                        <div className="flex items-start justify-between">
                                            <h4 className="font-semibold text-sm">{pothole.roadName}</h4>
                                            <span className={`px-2 py-0.5 text-xs font-bold text-white rounded-full ${getStatusColor(pothole.status)}`}>{pothole.status}</span>
                                        </div>
                                        <div className="flex items-center justify-between mt-1.5">
                                            <div className="flex items-center px-2 py-0.5 rounded-full text-xs" style={{ backgroundColor: `${dangerColor}20`, color: dangerColor }}>{dangerLabel}</div>
                                            <div className="flex gap-2">
                                                {pothole.status === 'Open' && <Button onClick={(e) => { e.stopPropagation(); onUpdateStatus(pothole.id, 'In Progress')}} className="text-xs py-0.5 px-2">Start Work</Button>}
                                                {pothole.status === 'In Progress' && <Button onClick={(e) => { e.stopPropagation(); onFixPothole(pothole)}} className="text-xs py-0.5 px-2">Mark as Fixed</Button>}
                                            </div>
                                        </div>
                                    </div>
                                    );
                                })}
                                </div>
                            )}
                        </div>
                    ))
                ) : (
                    <div className="p-4 text-center text-muted-foreground flex flex-col items-center justify-center h-full">
                        <ShieldCheckIcon className="w-12 h-12 mx-auto mb-3 text-green-500" />
                        <h3 className="font-semibold text-lg">All Clear!</h3>
                        <p className="text-sm">No pending potholes in your jurisdiction.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

// --- Header Component ---
const Header = ({ onLogout, toggleTheme, theme, userRole, onNavigateToReports }: { onLogout: () => void; toggleTheme: () => void; theme: string; userRole: UserRole; onNavigateToReports: () => void; }) => (
    <header className="bg-card border-b border-border p-3 flex items-center justify-between shadow-sm z-20">
        <div className="flex items-center">
            <RoadIcon className="w-8 h-8 text-primary" />
            <h1 className="ml-2 text-xl font-bold hidden sm:block">Namma Road</h1>
        </div>
        <div className="flex items-center gap-2">
            {userRole === UserRole.AUTHORITY && (
                <Button onClick={onNavigateToReports} className="text-sm bg-secondary text-secondary-foreground hover:bg-secondary/80">
                    View Reports
                </Button>
            )}
            <button onClick={toggleTheme} className="p-2 rounded-full hover:bg-accent" aria-label="Toggle theme">
                 {theme === 'light' ? <span className="text-xl">🌙</span> : <span className="text-xl">☀️</span>}
            </button>
            <Button onClick={onLogout} className="text-sm">Logout</Button>
            <button className="md:hidden p-2 rounded-full hover:bg-accent">
                <MenuIcon className="w-6 h-6"/>
            </button>
        </div>
    </header>
);

// --- Toolbar for Citizen View ---
const Toolbar = ({ view, setView }: { view: 'map' | 'grid', setView: (view: 'map' | 'grid') => void }) => (
    <div className="p-3 border-b border-border bg-card flex items-center justify-between">
        <div>
            <h2 className="text-xl font-bold">Citizen Dashboard</h2>
            <p className="text-sm text-muted-foreground">View and report potholes in your area.</p>
        </div>
        <div className="flex items-center gap-2 p-1 bg-secondary rounded-lg">
            <button onClick={() => setView('grid')} className={`px-3 py-1.5 text-sm font-semibold rounded-md transition-colors ${view === 'grid' ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground hover:bg-background/70'}`}>
                <GridIcon className="w-5 h-5 sm:hidden"/> <span className="hidden sm:inline">Grid View</span>
            </button>
            <button onClick={() => setView('map')} className={`px-3 py-1.5 text-sm font-semibold rounded-md transition-colors ${view === 'map' ? 'bg-primary text-primary-foreground shadow' : 'text-muted-foreground hover:bg-background/70'}`}>
                <MapIcon className="w-5 h-5 sm:hidden"/> <span className="hidden sm:inline">Map View</span>
            </button>
        </div>
    </div>
);


export function Dashboard({ userRole, authorityOrg, authorityDistrict, onLogout, theme, toggleTheme, onNavigateToReports }: DashboardProps) {
    const [potholes, setPotholes] = useState<Pothole[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [view, setView] = useState<'map' | 'grid'>('grid');
    const [authorityView, setAuthorityView] = useState<'list' | 'map'>('list');
    const [selectedPothole, setSelectedPothole] = useState<Pothole | null>(null);
    const [imageModalPothole, setImageModalPothole] = useState<Pothole | null>(null);
    const [fixModalPothole, setFixModalPothole] = useState<Pothole | null>(null);
    const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const [map, setMap] = useState<L.Map | null>(null);

    useEffect(() => {
        (async () => {
            setIsLoading(true);
            try {
                const data = await fetchPotholes();
                setPotholes(data);
            } catch (error) {
                console.error("Failed to fetch potholes:", error);
                alert("Could not load pothole data. Please check your connection and try again.");
            } finally {
                setIsLoading(false);
            }
        })();
    }, []);

    useEffect(() => {
        if (userRole === UserRole.AUTHORITY) {
            setAuthorityView('list');
            setSelectedPothole(null);
        }
    }, [userRole]);
    
    const handleSelectPothole = useCallback((pothole: Pothole) => {
        setSelectedPothole(pothole);
        if (userRole === UserRole.CITIZEN && map) {
            map.flyTo([pothole.lat, pothole.lng], 16, { animate: true, duration: 1 });
        }
    }, [map, userRole]);

    const handleAuthorityLocate = useCallback((pothole: Pothole) => {
        setSelectedPothole(pothole);
        setAuthorityView('map');
    }, []);

    const handleClearSelection = useCallback(() => {
        setSelectedPothole(null);
    }, []);

    const handleUpdateStatus = async (id: number, status: Pothole['status']) => {
        try {
            const updatedPothole = await updatePotholeStatus(id, status);
            setPotholes(prev => prev.map(p => p.id === id ? updatedPothole : p));
        } catch (error) {
            console.error("Failed to update status:", error);
            alert("Error: Could not update pothole status.");
        }
    };
    
    const handleFixSubmit = async (id: number, image: string, fixerName: string) => {
        try {
            const updatedPothole = await markPotholeAsFixed(id, image, fixerName);
            setPotholes(prev => prev.map(p => p.id === id ? updatedPothole : p));
            setFixModalPothole(null);
            if(selectedPothole?.id === id) setSelectedPothole(null);
        } catch (error) {
            console.error("Failed to submit fix:", error);
            // Re-throw the error so the modal can display it
            throw error;
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-background">
                <Spinner className="w-12 h-12" />
                <p className="mt-4 text-muted-foreground">Loading Dashboard...</p>
            </div>
        );
    }

    const isCitizenGridView = view === 'grid' && userRole === UserRole.CITIZEN;

    return (
        <div className="h-screen w-screen bg-background text-foreground flex flex-col overflow-hidden">
            <Header onLogout={onLogout} toggleTheme={toggleTheme} theme={theme} userRole={userRole} onNavigateToReports={onNavigateToReports}/>

            <div className="flex-1 flex relative overflow-hidden">
                <div className="flex-1 flex flex-col">
                    {userRole === UserRole.CITIZEN && <Toolbar view={view} setView={setView} />}
                    <main className="flex-1 p-4 bg-secondary/30 relative overflow-y-auto">
                         {userRole === UserRole.AUTHORITY ? (
                             <AuthorityView
                                potholes={potholes}
                                onSelectPothole={handleSelectPothole}
                                onUpdateStatus={handleUpdateStatus}
                                onFixPothole={setFixModalPothole}
                                selectedPothole={selectedPothole}
                                authorityOrg={authorityOrg!}
                                authorityDistrict={authorityDistrict!}
                                theme={theme}
                                view={authorityView}
                                onBackToList={() => setAuthorityView('list')}
                                setMap={setMap}
                            />
                        ) : isCitizenGridView ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 animate-fadeInUp">
                                {potholes.map(pothole => {
                                    const { label: dangerLabel, color: dangerColor } = getDangerInfo(pothole.danger_level);
                                    return (
                                        <div key={pothole.id} onClick={() => handleSelectPothole(pothole)} className="bg-card rounded-lg border border-border shadow-md overflow-hidden cursor-pointer group transition-all hover:shadow-xl hover:border-primary">
                                            <div className="relative">
                                                <img src={pothole.image} alt={pothole.roadName} className="h-40 w-full object-cover transition-transform group-hover:scale-105" />
                                                <div className="absolute top-2 right-2 flex items-center gap-1 bg-black/50 text-white text-xs px-2 py-1 rounded-full font-bold">
                                                    <span style={{ color: dangerColor }}>
                                                        <AlertTriangleIcon className="w-3 h-3" />
                                                    </span>
                                                    {dangerLabel}
                                                </div>
                                                <div className={`absolute bottom-2 right-2 px-2 py-0.5 text-xs font-bold text-white rounded-full ${getStatusColor(pothole.status)}`}>{pothole.status}</div>
                                            </div>
                                            <div className="p-3">
                                                <h3 className="font-semibold truncate">{pothole.roadName}</h3>
                                                <p className="text-sm text-muted-foreground truncate">{pothole.area}, {pothole.district}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                             <RoutePlanner 
                                potholes={potholes} 
                                onPotholeSelect={handleSelectPothole}
                                selectedPothole={selectedPothole}
                                setMap={setMap}
                                theme={theme}
                            />
                        )}
                    </main>
                </div>
                <PotholeDetailSidebar
                    pothole={selectedPothole}
                    onClose={handleClearSelection}
                    onImageClick={setImageModalPothole}
                    onNavigate={userRole === UserRole.AUTHORITY ? handleAuthorityLocate : handleSelectPothole}
                    userRole={userRole}
                />
            </div>
            
            <div className="fixed bottom-5 right-5 z-[2000] flex flex-col gap-3">
                 <button onClick={() => setIsFeedbackModalOpen(true)} className="bg-primary text-primary-foreground rounded-full p-3 shadow-lg hover:bg-primary/90 transition-transform transform hover:scale-110" title="Feedback">
                    <MessageSquareIcon className="w-6 h-6"/>
                </button>
                 <button onClick={() => setIsSettingsModalOpen(true)} className="bg-card border border-border text-foreground rounded-full p-3 shadow-lg hover:bg-accent transition-transform transform hover:scale-110" title="Settings">
                    <SettingsIcon className="w-6 h-6"/>
                </button>
            </div>

            {imageModalPothole && (
                <ImageModal
                    pothole={imageModalPothole}
                    onClose={() => setImageModalPothole(null)}
                    onNavigate={(pothole) => {
                        setImageModalPothole(null);
                        handleSelectPothole(pothole);
                    }}
                    userRole={userRole}
                />
            )}
            {fixModalPothole && (
                <FixPotholeModal
                    pothole={fixModalPothole}
                    onClose={() => setFixModalPothole(null)}
                    onSubmit={handleFixSubmit}
                />
            )}
            <FeedbackModal isOpen={isFeedbackModalOpen} onClose={() => setIsFeedbackModalOpen(false)} />
            <SettingsModal 
                isOpen={isSettingsModalOpen} 
                onClose={() => setIsSettingsModalOpen(false)}
                theme={theme}
                toggleTheme={toggleTheme}
                onLogout={onLogout}
                user={{ name: 'Current User', email: authorityDistrict ? `${authorityOrg}@gov.in` : 'citizen@email.com', role: userRole }}
            />
        </div>
    );
}