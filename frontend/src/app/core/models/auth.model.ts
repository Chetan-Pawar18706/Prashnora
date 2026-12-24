export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'player';
  teamNumber?: number | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}
