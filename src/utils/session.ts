let currentAccessToken: string | undefined;

export const setCurrentAccessToken = (value?: string) => {
  currentAccessToken = value?.trim() || undefined;
};

export const getCurrentAccessToken = () => currentAccessToken;
