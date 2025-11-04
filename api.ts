import { Pothole } from './types';

// --- Configuration ---
// Set this to false to use the real API. Set to true to use mock data.
const USE_MOCK_API = true;
const API_BASE_URL = '/api'; // Replace with your actual API base URL if different
const API_DELAY = 300; // Delay for mock API responses

// --- Mock Data ---
// This data is used only when USE_MOCK_API is true.
const getInitialPotholeData = (): Pothole[] => {
    return [
      {
        "id": 101,
        "roadName": "NH-32 (GST Road)",
        "area": "Teynampet",
        "district": "Chennai",
        "lat": 13.047,
        "lng": 80.25,
        "danger_level": 4,
        "image": "https://picsum.photos/seed/pothole1/400/300",
        "status": "Open",
        "detected_date": "2025-09-01",
        "reported_by": "citizen",
        "authority": "urbanRoads"
      },
      {
        "id": 102,
        "roadName": "Cross-Cut Road",
        "area": "Gandhipuram",
        "district": "Coimbatore",
        "lat": 11.018,
        "lng": 76.96,
        "danger_level": 5,
        "image": "https://picsum.photos/seed/pothole2/400/300",
        "status": "Open",
        "detected_date": "2025-09-02",
        "reported_by": "citizen",
        "authority": "urbanRoads"
      },
      {
        "id": 103,
        "roadName": "SH-33 (Ring Road)",
        "area": "Simmakkal",
        "district": "Madurai",
        "lat": 9.9252,
        "lng": 78.1198,
        "danger_level": 2,
        "image": "https://picsum.photos/seed/pothole3/400/300",
        "fixed_image": "https://picsum.photos/seed/pothole3-fixed/400/300",
        "status": "Fixed",
        "detected_date": "2025-08-28",
        "fixed_date": "2025-09-05",
        "authority": "stateAndDistrictRoads",
        "fixed_by": "R. Kumar, JE"
      },
      {
        "id": 104,
        "roadName": "EVN Road",
        "area": "Collectorate",
        "district": "Erode",
        "lat": 11.3410,
        "lng": 77.7172,
        "danger_level": 3,
        "image": "https://picsum.photos/seed/pothole4/400/300",
        "status": "In Progress",
        "detected_date": "2025-08-30",
        "authority": "urbanRoads"
      },
      {
        "id": 105,
        "roadName": "NH-32 (GST Road)",
        "area": "Tambaram",
        "district": "Chengalpattu",
        "lat": 12.9249,
        "lng": 80.1345,
        "danger_level": 5,
        "image": "https://picsum.photos/seed/pothole5/400/300",
        "status": "Open",
        "detected_date": "2025-09-03",
        "authority": "nationalHighways"
      },
      {
        "id": 106,
        "roadName": "Thillai Nagar Main Road",
        "area": "Thillai Nagar",
        "district": "Tiruchirappalli",
        "lat": 10.824,
        "lng": 78.67,
        "danger_level": 4,
        "image": "https://picsum.photos/seed/pothole6/400/300",
        "status": "Open",
        "detected_date": "2025-09-04",
        "reported_by": "citizen",
        "authority": "urbanRoads"
      },
      {
        "id": 107,
        "roadName": "Panchayat Union Road",
        "area": "Kayathar",
        "district": "Thoothukudi",
        "lat": 8.7642,
        "lng": 78.1348,
        "danger_level": 3,
        "image": "https://picsum.photos/seed/pothole7/400/300",
        "status": "Open",
        "detected_date": "2025-09-05",
        "reported_by": "citizen",
        "authority": "ruralRoads"
      },
      {
        "id": 108,
        "roadName": "NH-544 (Coimbatore Bypass)",
        "area": "Neelambur",
        "district": "Coimbatore",
        "lat": 11.08,
        "lng": 77.06,
        "danger_level": 5,
        "image": "https://picsum.photos/seed/pothole8/400/300",
        "status": "Open",
        "detected_date": "2025-09-06",
        "reported_by": "citizen",
        "authority": "nationalHighways"
      }
    ];
};
let mockPotholes: Pothole[] = getInitialPotholeData();

// --- API Client ---

/**
 * A generic fetch wrapper for making API calls.
 * @param endpoint - The API endpoint to call (e.g., '/potholes').
 * @param options - Optional fetch options (method, body, etc.).
 */
const apiFetch = async <T>(endpoint: string, options: RequestInit = {}): Promise<T> => {
    const { method = 'GET', headers, body } = options;
    const config: RequestInit = {
        method,
        headers: {
            // 'Authorization': `Bearer ${localStorage.getItem('authToken')}`,
            'Content-Type': 'application/json',
            ...headers,
        },
        body,
    };

    // For FormData, let the browser set the Content-Type header
    if (body instanceof FormData) {
        delete (config.headers as Record<string, string>)['Content-Type'];
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'An unknown error occurred' }));
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
    }

    // Handle responses with no content
    if (response.status === 204) {
        return null as T;
    }

    return response.json();
};

// --- API Functions ---

export const fetchPotholes = async (): Promise<Pothole[]> => {
    if (USE_MOCK_API) {
        console.log('[MOCK] Fetching all potholes');
        return new Promise(resolve => setTimeout(() => resolve(mockPotholes), API_DELAY));
    }
    return apiFetch<Pothole[]>('/potholes');
};


export const updatePotholeStatus = (id: number, status: Pothole['status']): Promise<Pothole> => {
     if (USE_MOCK_API) {
        console.log(`[MOCK] Updating pothole ${id} to status ${status}`);
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                const potholeIndex = mockPotholes.findIndex(p => p.id === id);
                if (potholeIndex !== -1) {
                    mockPotholes[potholeIndex].status = status;
                    resolve(mockPotholes[potholeIndex]);
                } else {
                    reject(new Error("Pothole not found"));
                }
            }, API_DELAY);
        });
    }
    return apiFetch<Pothole>(`/potholes/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
    });
};

export const markPotholeAsFixed = (id: number, fixed_image: string, fixed_by: string): Promise<Pothole> => {
    if (USE_MOCK_API) {
        console.log(`[MOCK] Marking pothole ${id} as fixed by ${fixed_by}`);
         return new Promise((resolve, reject) => {
            setTimeout(() => {
                const potholeIndex = mockPotholes.findIndex(p => p.id === id);
                if (potholeIndex !== -1) {
                    mockPotholes[potholeIndex].status = 'Fixed';
                    mockPotholes[potholeIndex].fixed_image = fixed_image; // In real app, this would be a URL
                    // FIX: Corrected typo from `mockPothole s` to `mockPotholes`.
                    mockPotholes[potholeIndex].fixed_by = fixed_by;
                    mockPotholes[potholeIndex].fixed_date = new Date().toISOString().split('T')[0];
                    resolve(mockPotholes[potholeIndex]);
                } else {
                    reject(new Error("Pothole not found"));
                }
            }, API_DELAY);
        });
    }
    
    // In a real app, you'd convert the base64 image to a Blob/File to send
    const formData = new FormData();
    // const imageBlob = ... // logic to convert base64 to Blob
    // formData.append('fixed_image', imageBlob, 'fixed_pothole.jpg');
    formData.append('fixed_by', fixed_by);

    return apiFetch<Pothole>(`/potholes/${id}/fix`, {
        method: 'POST',
        body: formData, // The body is FormData, not JSON
    });
};

export const addPothole = async (potholeData: Omit<Pothole, 'id'>): Promise<Pothole> => {
    if (USE_MOCK_API) {
        console.log('[MOCK] Adding new pothole:', potholeData);
        return new Promise(resolve => {
            setTimeout(() => {
                const newPothole: Pothole = {
                    ...potholeData,
                    id: Math.max(0, ...mockPotholes.map(p => p.id)) + 1,
                };
                mockPotholes.unshift(newPothole);
                resolve(newPothole);
            }, API_DELAY);
        });
    }
    const formData = new FormData();
    // Append fields to formData, including the image file
    // return apiFetch<Pothole>('/potholes', { method: 'POST', body: formData });
    // Placeholder since the form doesn't exist yet.
    return Promise.reject("Add Pothole form not implemented");
};

export const submitFeedback = async (rating: number, comment: string): Promise<{ message: string }> => {
    if (USE_MOCK_API) {
        console.log(`[MOCK] Submitting feedback: ${rating} stars, comment: "${comment}"`);
        return new Promise(resolve => setTimeout(() => resolve({ message: 'Feedback submitted successfully.' }), API_DELAY));
    }
    return apiFetch<{ message: string }>('/feedback', {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
    });
};