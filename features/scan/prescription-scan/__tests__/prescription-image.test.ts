import { pickPrescriptionImage } from "../prescription-image";

const mockPermission = jest.fn();
const mockCamera = jest.fn();
const mockGallery = jest.fn();
const mockManipulate = jest.fn();
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: () => mockPermission(),
  launchCameraAsync: () => mockCamera(),
  launchImageLibraryAsync: () => mockGallery(),
}));
jest.mock("expo-image-manipulator", () => ({
  ImageManipulator: { manipulate: (uri: string) => mockManipulate(uri) },
  SaveFormat: { JPEG: "jpeg" },
}));
const rendered = { saveAsync: jest.fn(), release: jest.fn() };
const context = { resize: jest.fn(), renderAsync: jest.fn(), release: jest.fn() };
beforeEach(() => {
  jest.resetAllMocks();
  mockManipulate.mockReturnValue(context);
  context.renderAsync.mockResolvedValue(rendered);
  rendered.saveAsync.mockResolvedValue({ uri: "out.jpg" });
});
it("권한이 없으면 카메라를 열지 않는다", async () => {
  mockPermission.mockResolvedValue({ granted: false });
  await expect(pickPrescriptionImage("camera")).rejects.toThrow("카메라 접근 권한");
  expect(mockCamera).not.toHaveBeenCalled();
});
it("촬영을 취소하면 변환 없이 종료한다", async () => {
  mockPermission.mockResolvedValue({ granted: true });
  mockCamera.mockResolvedValue({ canceled: true, assets: null });
  await expect(pickPrescriptionImage("camera")).resolves.toBeNull();
  expect(mockManipulate).not.toHaveBeenCalled();
});
it("선택한 사진이 없으면 오류를 알린다", async () => {
  mockGallery.mockResolvedValue({ canceled: false, assets: [] });
  await expect(pickPrescriptionImage("gallery")).rejects.toThrow("선택한 사진");
});
it.each([
  [2400, 1800, null],
  [2401, 1800, { width: 2400 }],
  [1800, 2401, { height: 2400 }],
] as const)("%i × %i 사진의 긴 변을 최대 2400으로 제한하고 JPEG로 저장한다", async (width, height, resize) => {
  mockGallery.mockResolvedValue({ assets: [{ uri: "in.heic", width, height }] });
  await expect(pickPrescriptionImage("gallery")).resolves.toBe("out.jpg");
  expect(mockPermission).not.toHaveBeenCalled();
  expect(mockManipulate).toHaveBeenCalledWith("in.heic");
  if (resize) expect(context.resize).toHaveBeenCalledWith(resize);
  else expect(context.resize).not.toHaveBeenCalled();
  expect(rendered.saveAsync).toHaveBeenCalledWith({ format: "jpeg", compress: 0.9 });
  expect(rendered.release).toHaveBeenCalledTimes(1);
  expect(context.release).toHaveBeenCalledTimes(1);
});
it("JPEG 저장 실패 시 렌더링 결과와 컨텍스트를 모두 해제한다", async () => {
  mockGallery.mockResolvedValue({ assets: [{ uri: "in.png", width: 10, height: 20 }] });
  const error = new Error("저장 실패");
  rendered.saveAsync.mockRejectedValue(error);
  await expect(pickPrescriptionImage("gallery")).rejects.toBe(error);
  expect(rendered.release).toHaveBeenCalledTimes(1);
  expect(context.release).toHaveBeenCalledTimes(1);
});
