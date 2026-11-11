import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class GitPushDto {
    @ApiPropertyOptional({ description: 'Commit message for the git commit', example: 'feat: implement user dashboard' })
    @IsString()
    @IsOptional()
    commitMessage?: string;

    @ApiPropertyOptional({ description: 'Target branch to push to', default: 'main' })
    @IsString()
    @IsOptional()
    branch?: string;

    @ApiPropertyOptional({ description: 'Remote repository HTTPS URL', example: 'https://github.com/owner/repo.git' })
    @IsString()
    @IsOptional()
    remoteUrl?: string;

    @ApiPropertyOptional({ description: 'GitHub Personal Access Token (PAT) for HTTPS push' })
    @IsString()
    @IsOptional()
    githubToken?: string;

    @ApiPropertyOptional({ description: 'Author name for the commit', default: 'Devin AI' })
    @IsString()
    @IsOptional()
    authorName?: string;

    @ApiPropertyOptional({ description: 'Author email for the commit', default: 'devin@ai-agent.local' })
    @IsString()
    @IsOptional()
    authorEmail?: string;
}

