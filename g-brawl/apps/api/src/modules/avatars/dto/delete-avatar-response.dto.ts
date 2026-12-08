export class DeleteAvatarResponseDto {
  id!: string;
  isActive = false;

  static from(id: string): DeleteAvatarResponseDto {
    const dto = new DeleteAvatarResponseDto();
    dto.id = id;
    dto.isActive = false;
    return dto;
  }
}
