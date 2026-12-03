// Native: photo upload needs an image picker package (react-native-image-picker), which isn't
// installed yet. Until then the Photos screen explains that uploads are web-only.
export const canPickImage = () => false;
export const pickImage = async () => null;
