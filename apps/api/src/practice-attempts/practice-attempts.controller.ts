
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
} from '@nestjs/common';

import { PracticeAttemptsService } from './practice-attempts.service';

@Controller('practice-attempts')
export class PracticeAttemptsController {
  constructor(private readonly practice: PracticeAttemptsService) {}

  private token(header?: string): string {
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    return match?.[1] ?? '';
  }

  @Post('start')
  start(
    @Headers('authorization') auth: string,
    @Body()
    body: {
      testId?: string;
      questionIds?: string[];
      topicId?: string;
      chapterId?: string;
      subjectId?: string;
      autoMix?: boolean;
      difficulty?: string;
      limit?: number;
      pyqOnly?: boolean;
      pyqYear?: number;
      pyqExam?: string;
      pyqPaper?: string;
    },
  ) {
    return this.practice.start(this.token(auth), body);
  }

  @Post(':id/answer')
  saveAnswer(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body()
    body: {
      attemptQuestionId: string;
      selectedOptionId?: string;
      answerText?: string;
      timeTakenSeconds?: number;
    },
  ) {
    return this.practice.saveAnswer(this.token(auth), id, body);
  }

  @Post(':id/submit')
  submit(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.practice.submit(this.token(auth), id);
  }

  @Get('history')
  history(@Headers('authorization') auth: string) {
    return this.practice.history(this.token(auth));
  }

  @Get(':id')
  getAttempt(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    return this.practice.getAttempt(this.token(auth), id);
  }
}

