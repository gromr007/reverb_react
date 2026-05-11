import { useState, useEffect } from 'react';
import reactLogo from './assets/react.svg';
import viteLogo from '/vite.svg';
import Chat from './components/Chat';
import './App.css';
import axios from 'axios';

function App() {
    const [count, setCount] = useState(0);
    const [showChat, setShowChat] = useState(true);
    const [chatData, setChatData] = useState({
        authUserId: null,
        chatRoomId: null,
        oldMessages: []
    });
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    const authToken = import.meta.env.VITE_TOKEN_CHAT_BACK;

    // Загрузка данных чата из API
    useEffect(() => {
        const fetchChatData = async () => {
            try {
                setIsLoading(true);
                const token = localStorage.getItem('react_auth_token');

                const response = await axios.get(
                    `${import.meta.env.VITE_API_URL}/api/chat/1`,
                    {
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Accept': 'application/json',
                        },
                        withCredentials: false,
                    }
                );

                setChatData({
                    authUserId: response.data.user_id || 1,
                    chatRoomId: response.data.chat_room_id || 1,
                    oldMessages: response.data.messages || []
                });
            } catch (error) {
                console.error('Ошибка загрузки данных чата:', error);
                setError('Не удалось загрузить данные чата');

                // Демо данные на случай ошибки
                setChatData({
                    authUserId: 1,
                    chatRoomId: 1,
                    oldMessages: [
                        {
                            id: 1,
                            text: "Добро пожаловать в чат!",
                            from: { id: 1, name: "Система" },
                            created_at: new Date().toISOString()
                        }
                    ]
                });
            } finally {
                setIsLoading(false);
            }
        };

        fetchChatData();
    }, []);

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-8">
            <div className="w-full px-6">
                {/* Шапка */}
                <header className="bg-white rounded-2xl shadow-lg p-6 mb-8">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        <div className="flex items-center space-x-4">
                            <a href="https://vite.dev" target="_blank" rel="noreferrer">
                                <img src={viteLogo} className="logo h-10 w-auto hover:scale-110 transition-transform" alt="Vite logo" />
                            </a>
                            <a href="https://react.dev" target="_blank" rel="noreferrer">
                                <img src={reactLogo} className="logo react h-10 w-auto hover:scale-110 transition-transform" alt="React logo" />
                            </a>
                            <div>
                                <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                                    React Chat + Laravel Echo
                                </h1>
                                <p className="text-gray-600">Реальное время с WebSocket соединением</p>
                            </div>
                        </div>
                    </div>
                </header>


                <div className="flex flex-col md:flex-row gap-8 mb-8 w-full">
                    
                    {/* Левая колонка - статистика */}
                    <div className="w-full md:w-[30%] shrink-0 bg-white rounded-2xl shadow-lg p-6">
                        <h2 className="text-2xl font-bold text-gray-800 mb-4">📊 Статистика</h2>
                        <div className="space-y-4">
                            <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                                <span className="text-gray-600">ID пользователя:</span>
                                <span className="font-bold text-blue-600">{chatData.authUserId || '—'}</span>
                            </div>
                            <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                                <span className="text-gray-600">ID комнаты:</span>
                                <span className="font-bold text-purple-600">{chatData.chatRoomId || '—'}</span>
                            </div>
                            <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                                <span className="text-gray-600">Сообщений:</span>
                                <span className="font-bold text-green-600">{chatData.oldMessages.length}</span>
                            </div>
                        </div>
                    </div>

                    {/* Правая колонка - настройки окружения */}
                    <div className="w-full md:w-[70%] bg-white rounded-2xl shadow-lg p-6">
                        <h2 className="text-2xl font-bold text-gray-800 mb-4">🔧 Настройки окружения</h2>
                        <div className="space-y-3 text-sm font-mono bg-gray-50 p-4 rounded-lg">
                            <div className="flex justify-between border-b pb-2">
                                <span className="text-gray-600">VITE_API_URL:</span>
                                <span className="font-bold">{import.meta.env.VITE_API_URL || 'Не задано'}</span>
                            </div>
                            <div className="flex justify-between border-b pb-2">
                                <span className="text-gray-600">VITE_WS_HOST:</span>
                                <span className="font-bold">{import.meta.env.VITE_WS_HOST || 'localhost'}</span>
                            </div>
                            <div className="flex justify-between border-b pb-2">
                                <span className="text-gray-600">VITE_WS_PORT:</span>
                                <span className="font-bold">{import.meta.env.VITE_WS_PORT || '6001'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-600">Токен:</span>
                                <span className={`font-bold ${localStorage.getItem('react_auth_token') ? 'text-green-600' : 'text-red-600'}`}>
                                    {localStorage.getItem('react_auth_token') ? 'Установлен' : 'Отсутствует'}
                                </span>
                            </div>
                        </div>
                    </div>

                </div>


                {/* Чат */}
                {showChat && (
                    <div className="animate-fadeIn w-full">
                        {isLoading ? (
                            <div className="bg-white rounded-2xl shadow-lg p-12 text-center">
                                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
                                <p className="text-gray-600">Загрузка чата...</p>
                            </div>
                        ) : error ? (
                            <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
                                <div className="flex items-center space-x-3 text-red-700 mb-4">
                                    <span className="text-2xl">⚠️</span>
                                    <div>
                                        <p className="font-bold">{error}</p>
                                        <p className="text-sm mt-1">Используются демо-данные</p>
                                    </div>
                                </div>
                                <Chat
                                    authUserId={chatData.authUserId}
                                    chatRoomId={chatData.chatRoomId}
                                    oldMessages={chatData.oldMessages}
                                />
                            </div>
                        ) : (
                            <Chat
                                authUserId={chatData.authUserId}
                                chatRoomId={chatData.chatRoomId}
                                oldMessages={chatData.oldMessages}
                            />
                        )}
                    </div>
                )}

                {/* Футер */}
                <footer className="mt-12 pt-8 border-t border-gray-200 text-center text-gray-500 text-sm">
                    <p>React Chat + Laravel Echo Demo • Реальное время с WebSocket</p>
                    <p className="mt-2">
                        <a
                            href="https://laravel.com/docs/broadcasting"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline"
                        >
                            Laravel Broadcasting Docs
                        </a>
                        {' • '}
                        <a
                            href="https://github.com/laravel/echo"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline"
                        >
                            Laravel Echo GitHub
                        </a>
                    </p>
                </footer>
            </div>
        </div>
    );


}

export default App;