import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Activity, ActivitySchema } from '../program/activity.schema';
import { ProgramModule } from '../program/program.module';
import {
  TrainingSheet,
  TrainingSheetSchema,
} from '../training-sheet/schemas/training-sheet.schema';
import {
  PunchupLibraryOverride,
  PunchupLibraryOverrideSchema,
  PunchupProgress,
  PunchupProgressSchema,
  PunchupRoundTemplate,
  PunchupRoundTemplateSchema,
  PunchupSession,
  PunchupSessionOverride,
  PunchupSessionOverrideSchema,
  PunchupSessionSchema,
} from './punchup.schemas';
import { PunchupService } from './punchup.service';

/** PunchUp (fase P1). As rotas ficam em punchup.controller.ts, registradas no TrainingDomainModule. */
@Module({
  imports: [
    ProgramModule,
    MongooseModule.forFeature([
      { name: PunchupProgress.name, schema: PunchupProgressSchema },
      { name: PunchupSession.name, schema: PunchupSessionSchema },
      { name: PunchupRoundTemplate.name, schema: PunchupRoundTemplateSchema },
      { name: PunchupSessionOverride.name, schema: PunchupSessionOverrideSchema },
      { name: PunchupLibraryOverride.name, schema: PunchupLibraryOverrideSchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: TrainingSheet.name, schema: TrainingSheetSchema },
    ]),
  ],
  providers: [PunchupService],
  exports: [PunchupService],
})
export class PunchupModule {}
