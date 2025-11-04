import React, { useState } from 'react';
import { UserRole } from '../types';
import { Button, XIcon, PaletteIcon, BellIcon, LogOutIcon } from './ui';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    theme: string;
    toggleTheme: () => void;
    onLogout: () => void;
    user: { name: string; email: string; role: UserRole | null };
}

const Switch = ({ checked, onChange, label }: { checked: boolean, onChange: (checked: boolean) => void, label: string }) => (
    <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`${checked ? 'bg-primary' : 'bg-muted'} relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-foreground transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2`}
    >
        <span className="sr-only">{label}</span>
        <span
            aria-hidden="true"
            className={`${checked ? 'translate-x-5' : 'translate-x-0'} pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`}
        />
    </button>
);


export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, theme, toggleTheme, onLogout, user }) => {
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 transition-opacity duration-300 z-[6000]"
            style={{ animation: 'fadeIn 0.2s ease-out' }}
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
        >
            <div
                className="bg-card rounded-lg shadow-2xl w-full max-w-lg overflow-hidden"
                onClick={(e) => e.stopPropagation()}
                style={{ animation: 'scaleUp 0.2s ease-out' }}
            >
                <div className="p-4 border-b border-border flex items-center justify-between">
                    <h2 id="settings-modal-title" className="text-xl font-bold text-primary">Settings</h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground" aria-label="Close">
                        <XIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6 space-y-6">
                    {/* Appearance Section */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold flex items-center gap-2 text-foreground">
                           <PaletteIcon className="w-5 h-5 text-muted-foreground" />
                           Appearance
                        </h3>
                        <div className="flex items-center justify-between p-3 bg-secondary/50 rounded-lg">
                            <label htmlFor="theme-toggle" className="font-medium text-secondary-foreground">
                                Dark Mode
                            </label>
                            <Switch checked={theme === 'dark'} onChange={() => toggleTheme()} label="Toggle Dark Mode" />
                        </div>
                    </div>

                    {/* Notifications Section */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold flex items-center gap-2 text-foreground">
                           <BellIcon className="w-5 h-5 text-muted-foreground" />
                           Notifications
                        </h3>
                        <div className="flex items-center justify-between p-3 bg-secondary/50 rounded-lg">
                            <label htmlFor="notif-toggle" className="font-medium text-secondary-foreground">
                                Email Notifications
                            </label>
                             <Switch checked={notificationsEnabled} onChange={setNotificationsEnabled} label="Toggle Email Notifications" />
                        </div>
                         <p className="text-xs text-muted-foreground px-1">Receive email updates about reported potholes and status changes.</p>
                    </div>

                    {/* Account Section */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-foreground">Account</h3>
                         <div className="p-3 bg-secondary/50 rounded-lg text-sm">
                            <p><span className="font-semibold text-muted-foreground">Logged in as:</span> {user.email}</p>
                            <p><span className="font-semibold text-muted-foreground">Role:</span> <span className="capitalize">{user.role}</span></p>
                        </div>
                    </div>
                </div>

                <div className="px-6 py-4 bg-secondary/50 border-t border-border flex justify-between items-center">
                     <Button onClick={onLogout} className="bg-destructive text-destructive-foreground hover:bg-destructive/80">
                        <LogOutIcon className="w-4 h-4 mr-2"/>
                        Logout
                    </Button>
                    <Button onClick={onClose}>Done</Button>
                </div>
            </div>
        </div>
    );
};