import React, { useState, useEffect } from 'react';
import { UserRole } from '../types';
import { Button, Spinner, RoadIcon, ArrowLeftIcon, GoogleIcon, MailIcon, KeyIcon, SmartphoneIcon } from './ui';

interface LoginPageProps {
  onLogin: (role: UserRole) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [view, setView] = useState<'roleSelection' | 'citizenLogin' | 'authorityLogin'>('roleSelection');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  
  // State for citizen login methods
  const [citizenLoginMethod, setCitizenLoginMethod] = useState<'password' | 'otp'>('password');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);

  useEffect(() => {
    // Reset OTP state when switching login methods or views
    setPhoneNumber('');
    setOtp('');
    setOtpSent(false);
    setIsSendingOtp(false);
  }, [citizenLoginMethod, view]);

  const handleLoginSubmit = (e: React.FormEvent, role: UserRole) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setTimeout(() => {
      onLogin(role);
      setIsLoggingIn(false);
    }, 1500);
  };
  
  const handleSendOtp = () => {
    if (phoneNumber.length < 10) {
        alert("Please enter a valid 10-digit phone number.");
        return;
    }
    setIsSendingOtp(true);
    setTimeout(() => {
        setIsSendingOtp(false);
        setOtpSent(true);
    }, 1500);
  };
  
  const header = (title: string, subtitle: string) => (
    <div className="text-center">
      <RoadIcon className="w-16 h-16 mx-auto text-primary" />
      <h1 className="mt-4 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted-foreground">{subtitle}</p>
    </div>
  );

  const renderRoleSelection = () => (
    <>
      {header('Namma Road', 'Report potholes, improve our roads.')}
      <div className="flex flex-col gap-4 pt-4">
        <button
          onClick={() => setView('authorityLogin')}
          className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-lg shadow-md hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary transition-transform transform hover:scale-105"
        >
          Authority Login
        </button>
        <button
          onClick={() => setView('citizenLogin')}
          className="w-full py-3 px-4 bg-secondary text-secondary-foreground font-semibold rounded-lg shadow-md hover:bg-secondary/80 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-secondary-foreground/50 transition-transform transform hover:scale-105"
        >
          Citizen Login
        </button>
      </div>
    </>
  );

  const renderAuthorityLogin = () => (
    <>
      <button onClick={() => setView('roleSelection')} className="absolute top-4 left-4 flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="w-4 h-4" /> Back
      </button>
      {header('Authority Portal', 'Please login with your official credentials.')}
      <form className="space-y-4" onSubmit={(e) => handleLoginSubmit(e, UserRole.AUTHORITY)}>
        <div>
          <label htmlFor="authorityId" className="block text-sm font-medium text-muted-foreground">Official ID / Email</label>
          <div className="relative mt-1">
            <MailIcon className="w-5 h-5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"/>
            <input type="email" name="authorityId" id="authorityId" required className="pl-10 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm" />
          </div>
        </div>
        <div>
          <label htmlFor="authorityPassword"className="block text-sm font-medium text-muted-foreground">Password</label>
          <div className="relative mt-1">
            <KeyIcon className="w-5 h-5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"/>
            <input type="password" name="authorityPassword" id="authorityPassword" required className="pl-10 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm" />
          </div>
        </div>
        <Button type="submit" className="w-full" disabled={isLoggingIn}>
          {isLoggingIn && <Spinner className="mr-2"/>}
          Login
        </Button>
      </form>
    </>
  );

  const renderCitizenLogin = () => (
     <>
      <button onClick={() => setView('roleSelection')} className="absolute top-4 left-4 flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="w-4 h-4" /> Back
      </button>
      {header('Citizen Access', 'Sign in to report and track issues.')}

      <div className="space-y-4 pt-4">
        <Button onClick={(e) => handleLoginSubmit(e as any, UserRole.CITIZEN)} className="w-full bg-white text-black border border-border hover:bg-gray-100">
            <GoogleIcon className="w-5 h-5 mr-3"/>
            Continue with Google
        </Button>

        <div className="relative">
            <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">
                Or sign in with
                </span>
            </div>
        </div>
        
        <div className="flex justify-center border-b border-border">
            <button
                onClick={() => setCitizenLoginMethod('password')}
                className={`flex-1 py-2 text-center text-sm font-semibold transition-colors ${citizenLoginMethod === 'password' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            >
                Password
            </button>
            <button
                onClick={() => setCitizenLoginMethod('otp')}
                className={`flex-1 py-2 text-center text-sm font-semibold transition-colors ${citizenLoginMethod === 'otp' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            >
                OTP
            </button>
        </div>

        {citizenLoginMethod === 'password' ? (
            <form className="space-y-4" onSubmit={(e) => handleLoginSubmit(e, UserRole.CITIZEN)}>
                <div>
                    <label htmlFor="citizenEmail" className="block text-sm font-medium text-muted-foreground">Email or Phone Number</label>
                    <div className="relative mt-1">
                        <MailIcon className="w-5 h-5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"/>
                        <input type="text" name="citizenEmail" id="citizenEmail" required className="pl-10 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm" />
                    </div>
                </div>
                <div>
                    <label htmlFor="citizenPassword"className="block text-sm font-medium text-muted-foreground">Password</label>
                    <div className="relative mt-1">
                        <KeyIcon className="w-5 h-5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"/>
                        <input type="password" name="citizenPassword" id="citizenPassword" required className="pl-10 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm" />
                    </div>
                </div>
                <div className="flex items-center justify-between text-sm">
                    <a href="#" className="font-medium text-primary hover:underline">Forgot your password?</a>
                </div>
                <Button type="submit" className="w-full" disabled={isLoggingIn}>
                    {isLoggingIn && <Spinner className="mr-2"/>}
                    Sign In
                </Button>
            </form>
        ) : (
            <form className="space-y-4" onSubmit={(e) => handleLoginSubmit(e, UserRole.CITIZEN)}>
                <div>
                    <label htmlFor="phoneNumber" className="block text-sm font-medium text-muted-foreground">Phone Number</label>
                    <div className="relative mt-1">
                        <SmartphoneIcon className="w-5 h-5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"/>
                        <input type="tel" name="phoneNumber" id="phoneNumber" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} required disabled={otpSent || isSendingOtp} className="pl-10 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm disabled:opacity-70" />
                    </div>
                </div>

                {otpSent && (
                    <div>
                        <label htmlFor="otp" className="block text-sm font-medium text-muted-foreground">Enter OTP</label>
                        <div className="relative mt-1">
                             <KeyIcon className="w-5 h-5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"/>
                            <input type="text" name="otp" id="otp" value={otp} onChange={(e) => setOtp(e.target.value)} required className="pl-10 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm" />
                        </div>
                    </div>
                )}
                
                {!otpSent ? (
                    <Button type="button" onClick={handleSendOtp} className="w-full" disabled={isSendingOtp || phoneNumber.length < 10}>
                        {isSendingOtp ? <Spinner className="mr-2"/> : null}
                        Send OTP
                    </Button>
                ) : (
                    <Button type="submit" className="w-full" disabled={isLoggingIn || otp.length < 4}>
                        {isLoggingIn && <Spinner className="mr-2"/>}
                        Sign In with OTP
                    </Button>
                )}
            </form>
        )}
        <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{' '}
            <a href="#" className="font-semibold text-primary hover:underline">
            Sign Up
            </a>
        </p>
      </div>
    </>
  );

  const renderContent = () => {
    switch(view) {
      case 'authorityLogin': return renderAuthorityLogin();
      case 'citizenLogin': return renderCitizenLogin();
      case 'roleSelection':
      default:
        return renderRoleSelection();
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-secondary dark:bg-dark-secondary">
      <div className="relative w-full max-w-md p-8 space-y-6 bg-card text-card-foreground border border-border rounded-xl shadow-lg transition-all duration-300">
        {renderContent()}
      </div>
    </div>
  );
};