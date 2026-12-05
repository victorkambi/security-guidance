import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api';

export async function login(email: string, password: string) {
  const res = await api.post('/login', { email, password });
  console.log('login response', JSON.stringify(res.data));
  await AsyncStorage.setItem('refreshToken', res.data.refreshToken);
  return res.data.user;
}
