import React from 'react';
import { RoadIcon, BuildingIcon, ArrowLeftIcon } from './ui';
import { authorityTypes } from '../staticData';

interface AuthoritySelectionPageProps {
  onSelect: (authorityType: string) => void;
  onLogout: () => void;
}

export const AuthoritySelectionPage: React.FC<AuthoritySelectionPageProps> = ({ onSelect, onLogout }) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-secondary dark:bg-dark-secondary p-4">
      <div className="w-full max-w-4xl p-8 space-y-8 bg-card text-card-foreground border border-border rounded-xl shadow-lg">
        <div className="text-center">
          <RoadIcon className="w-16 h-16 mx-auto text-primary" />
          <h1 className="mt-4 text-3xl font-bold tracking-tight">Welcome, Authority User</h1>
          <p className="mt-2 text-muted-foreground">
            Please select your department to view relevant pothole reports.
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {authorityTypes.map((type) => (
                <button
                    key={type.key}
                    onClick={() => onSelect(type.key)}
                    className="flex flex-col items-start text-left p-6 bg-secondary dark:bg-dark-secondary/50 border border-border rounded-lg shadow-sm hover:bg-accent hover:border-primary transition-all duration-200 group"
                >
                    <BuildingIcon className="w-10 h-10 mb-3 text-primary group-hover:scale-110 transition-transform" />
                    <h2 className="font-semibold text-lg text-foreground">{type.name}</h2>
                    <p className="text-sm text-muted-foreground mt-1">{type.description}</p>
                </button>
            ))}
        </div>

        <div className="pt-4 border-t border-border text-center">
             <button onClick={onLogout} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
                <ArrowLeftIcon className="w-4 h-4" />
                Back to Role Selection
            </button>
        </div>

      </div>
    </div>
  );
};
