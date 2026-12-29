
import { Module } from '@nestjs/common';

import { RewardsModule } from '../rewards/rewards.module';
import { PracticeAttemptsController } from './practice-attempts.controller';
import { PracticeAttemptsService } from './practice-attempts.service';

@Module({
  imports: [RewardsModule],
  controllers: [PracticeAttemptsController],
  providers: [PracticeAttemptsService],
})
export class PracticeAttemptsModule {}
