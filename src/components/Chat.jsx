import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

const Chat = ({ authUserId, chatRoomId, oldMessages: initialMessages }) => {
    const [messageInput, setMessageInput] = useState('');
    const [messages, setMessages] = useState(initialMessages || []);
    const [isConnected, setIsConnected] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [echo, setEcho] = useState(null);
    const messagesEndRef = useRef(null);
    const token = localStorage.getItem('react_auth_token');

    // Жизненный цикл подключения и подписки (Единый поток)
    useEffect(() => {
        if (!chatRoomId || !authUserId) {
            console.warn('Не указаны chatRoomId или authUserId');
            return;
        }

        console.log('Инициализация Laravel Echo и подписка...');
        window.Pusher = Pusher;

        // Создаем локальный инстанс Echo для текущего монтирования компонента
        const echoInstance = new Echo({
            broadcaster: 'pusher',
            key: import.meta.env.VITE_PUSHER_APP_KEY || 'local',
            cluster: import.meta.env.VITE_PUSHER_APP_CLUSTER || 'mt1',
            wsHost: import.meta.env.VITE_WS_HOST || window.location.hostname,
            wsPort: import.meta.env.VITE_WS_PORT || 6001,
            wssPort: import.meta.env.VITE_WSS_PORT || 6001,
            forceTLS: false,
            encrypted: true,
            disableStats: true,
            enabledTransports: ['ws', 'wss'],
            authEndpoint: `${import.meta.env.VITE_API_URL}/api/broadcasting/auth`,
            auth: {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || '',
                },
				withCredentials: false,
                credentials: 'omit'
            },
        });

        setEcho(echoInstance);

        // Бинд статусных событий сокета
        echoInstance.connector.pusher.connection.bind('connected', () => {
            console.log('✅ WebSocket подключен');
            setIsConnected(true);
        });

        echoInstance.connector.pusher.connection.bind('disconnected', () => {
            console.log('⚠️ WebSocket отключен');
            setIsConnected(false);
        });

        echoInstance.connector.pusher.connection.bind('error', (error) => {
            console.error('❌ Ошибка соединения:', error);
            setIsConnected(false);
        });

        // Подписываемся на канал чата
        console.log(`Подписка на канал: chat.${chatRoomId}`);
        const channel = echoInstance.join(`chat.${chatRoomId}`);

        channel
            .here((users) => {
                console.log('✅ Пользователи онлайн:', users);
                setIsConnected(true);
            })
            .joining((user) => {
                console.log('👤 Пользователь присоединился:', user);
            })
            .leaving((user) => {
                console.log('👋 Пользователь вышел:', user);
            })
            .listen('NewMessage', (event) => {
                console.log('📩 Новое сообщение из сокета:', event);
                
                // Используем функциональный апдейт стейта prev => [...prev], 
                // чтобы гарантированно избежать проблемы замыкания старых сообщений
                setMessages((prevMessages) => {
                    const isDuplicate = prevMessages.some(m => String(m.id) === String(event.id));
                    if (isDuplicate) {
                        return prevMessages; // Пропускаем дубликат
                    }
                    return [...prevMessages, {
                        id: event.id || Date.now(),
                        text: event.message,
                        from: event.user,
                        created_at: event.created_at || new Date().toISOString()
                    }];
                });
            })
            .listen('MessageSent', (event) => {
                console.log('✉️ Сообщение отправлено бэкендом:', event);
            })
            .error((error) => {
                console.error('❌ Ошибка канала:', error);
                setIsConnected(false);
            });

        // Функция очистки (Cleanup) при размонтировании чата
        return () => {
            if (echoInstance) {
                console.log(`Безопасное отключение: покидаем канал chat.${chatRoomId}`);
                
                // Сначала отписываемся от канала, чтобы бэкенд зафиксировал выход
                echoInstance.leave(`chat.${chatRoomId}`);
                
                // Убираем слушатели транспорта сокета
                if (echoInstance.connector?.pusher?.connection) {
                    echoInstance.connector.pusher.connection.unbind('connected');
                    echoInstance.connector.pusher.connection.unbind('disconnected');
                    echoInstance.connector.pusher.connection.unbind('error');
                }
                
                // Вместо агрессивного .disconnect() мы просто мягко закрываем 
                // соединение текущего Pusher-клиента, давая ему очистить дескрипторы
                echoInstance.connector.disconnect();
            }
        };
    }, [chatRoomId, authUserId, token]); // Хук перезапустится только при смене комнаты или пользователя

    // Автоскролл к новым сообщениям
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest'
        });
    }, [messages]);

    // Отправка сообщения
    const sendMessage = async (e) => {
        e.preventDefault();
        if (!messageInput.trim() || isLoading) return;

        setIsLoading(true);
        const currentInput = messageInput;

        try {
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL}/api/send_message`,
                {
                    chat_room_id: chatRoomId,
                    message: currentInput,
                },
                {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                    },
                    withCredentials: false,
                }
            );

            console.log('Сообщение отправлено через API:', response.data);
            
            // Если в вашей системе бэкенд НЕ отправляет сообщение автору обратно в сокет (использует toOthers()), 
            // то мы добавляем его на экран здесь локально, чтобы оно у вас появилось:
            if (response.data && (response.data.id || response.data.message?.id)) {
                const serverMsg = response.data.message || response.data;
                setMessages(prev => {
                    if (prev.some(m => String(m.id) === String(serverMsg.id))) return prev;
                    return [...prev, {
                        id: serverMsg.id,
                        text: serverMsg.message || serverMsg.text || currentInput,
                        from: serverMsg.user || { id: authUserId, name: 'Вы' },
                        created_at: serverMsg.created_at || new Date().toISOString()
                    }];
                });
            }

            setMessageInput('');

        } catch (error) {
            console.error('❌ Ошибка отправки сообщения:', error);
            // Локальный фолбек для демо-режима
            setMessages(prev => [...prev, {
                id: Date.now(),
                text: currentInput,
                from: { id: authUserId, name: 'Вы' },
                created_at: new Date().toISOString()
            }]);
            setMessageInput('');
        } finally {
            setIsLoading(false);
        }
    };

    // Форматирование времени
    const formatTime = (dateString) => {
        try {
            const date = new Date(dateString);
            return date.toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });
        } catch {
            return new Date().toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });
        }
    };

    // Форматирование даты для группировки сообщений
    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        if (date.toDateString() === today.toDateString()) {
            return 'Сегодня';
        } else if (date.toDateString() === yesterday.toDateString()) {
            return 'Вчера';
        } else {
            return date.toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
        }
    };

    // Группировка сообщений по дате
    const groupedMessages = messages.reduce((groups, message) => {
        const date = formatDate(message.created_at);
        if (!groups[date]) {
            groups[date] = [];
        }
        groups[date].push(message);
        return groups;
    }, {});



    return (
        <div className="py-8">
            <div className="max-w-7xl mx-auto sm:px-6 lg:px-8">
                <div className="bg-white overflow-hidden shadow-lg sm:rounded-xl">
                    <div className="p-6">
                        {/* Заголовок и статус */}
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 gap-4">
                            <div>
                                <h2 className="text-2xl font-bold text-gray-800">Чат комната #{chatRoomId}</h2>
                                <p className="text-gray-600 mt-1">
                                    Пользователь ID!!!!: {authUserId}
                                </p>
                            </div>

                            <div className="flex items-center space-x-3">
                                <div className="flex items-center space-x-2">
                                    <div className={`w-3 h-3 rounded-full animate-pulse ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                                    <span className={`text-sm font-medium ${isConnected ? 'text-green-600' : 'text-red-600'}`}>
                                        {isConnected ? 'ONLINE' : 'OFFLINE'}
                                    </span>
                                </div>

                                <button
                                    onClick={() => {
                                        if (echo) {
                                            echo.disconnect();
                                            setTimeout(() => {
                                                const newEcho = initEcho();
                                                subscribeToChannel(newEcho);
                                            }, 1000);
                                        }
                                    }}
                                    className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                                >
                                    Переподключить
                                </button>
                            </div>
                        </div>

                        {/* Контейнер сообщений */}
                        <div className="mb-6 p-4 border border-gray-200 rounded-xl h-[500px] overflow-y-auto bg-gradient-to-b from-gray-50 to-white flex flex-col">
                            {Object.keys(groupedMessages).length === 0 ? (
                                <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                                    <div className="text-4xl mb-4">💬</div>
                                    <p className="text-lg">Нет сообщений</p>
                                    <p className="text-sm mt-2">Начните общение первым!</p>
                                </div>
                            ) : (
                                Object.entries(groupedMessages).map(([date, dateMessages]) => (
                                    <div key={date} className="mb-6">
                                        {/* Дата-разделитель */}
                                        <div className="flex items-center justify-center my-4">
                                            <div className="flex-1 h-px bg-gray-300"></div>
                                            <span className="mx-4 px-3 py-1 text-xs font-medium text-gray-500 bg-gray-100 rounded-full">
                                                {date}
                                            </span>
                                            <div className="flex-1 h-px bg-gray-300"></div>
                                        </div>

                                        {/* Сообщения за эту дату */}
                                        {dateMessages.map((message) => (
                                            <div
                                                key={message.id}
                                                className="mb-4 flex"
                                                style={{
                                                    justifyContent: Number(message.from.id) === Number(authUserId)
                                                        ? 'flex-end'
                                                        : 'flex-start'
                                                }}
                                            >
                                                <div className="max-w-[75%] lg:max-w-[65%]">
                                                    <div
                                                        className="flex flex-col"
                                                        style={{
                                                            alignItems: Number(message.from.id) === Number(authUserId)
                                                                ? 'flex-end'
                                                                : 'flex-start'
                                                        }}
                                                    >
                                                        {/* Имя пользователя и время */}
                                                        <div className="flex items-center space-x-2 mb-1">
                                                            <span className="text-sm font-semibold text-gray-700">
                                                                {message.from.name}
                                                            </span>
                                                            <span className="text-xs text-gray-500">
                                                                {formatTime(message.created_at)}
                                                            </span>
                                                        </div>

                                                        {/* Текст сообщения */}
                                                        <div
                                                            className={`p-4 border shadow-sm rounded-2xl ${
                                                                Number(message.from.id) === Number(authUserId)
                                                                    ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white border-blue-600 rounded-br-sm'
                                                                    : 'bg-gradient-to-r from-gray-100 to-white text-gray-800 border-gray-200 rounded-bl-sm'
                                                            }`}
                                                        >
                                                            <p className="break-words">{message.text}</p>
                                                        </div>

                                                        {/* Статус отправки (только для своих сообщений) */}
                                                        {Number(message.from.id) === Number(authUserId) && (
                                                            <div className="text-xs text-gray-400 mt-1 flex items-center space-x-1">
                                                                <span>✓</span>
                                                                <span>Доставлено</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ))
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Форма отправки сообщения */}
                        <form className="flex space-x-3" onSubmit={sendMessage}>
                            <div className="flex-1 relative">
                                <input
                                    type="text"
                                    value={messageInput}
                                    onChange={(e) => setMessageInput(e.target.value)}
                                    placeholder="Введите сообщение..."
                                    className="w-full px-5 py-4 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-100 focus:outline-none transition-all duration-200"
                                    required
                                    disabled={isLoading}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            sendMessage(e);
                                        }
                                    }}
                                />
                                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400">
                                    ↵ Enter для отправки
                                </div>
                            </div>
                            <button
                                type="submit"
                                className={`px-8 py-4 font-semibold rounded-xl whitespace-nowrap transition-all duration-200 flex items-center justify-center min-w-[120px] ${
                                    isLoading || !messageInput.trim()
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        : 'bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 shadow-lg hover:shadow-xl'
                                }`}
                                disabled={isLoading || !messageInput.trim()}
                            >
                                {isLoading ? (
                                    <>
                                        <svg className="animate-spin h-5 w-5 mr-2 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        Отправка...
                                    </>
                                ) : (
                                    'Отправить'
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Chat;

