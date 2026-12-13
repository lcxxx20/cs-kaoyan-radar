<script setup lang="ts">
import type { DegreeType, ExamType, School, ScoreLine } from '@cs-kaoyan-radar/shared';
import { showToast } from 'vant';
import { computed, reactive, ref, watch } from 'vue';
import {
  buildContributeIssueUrl,
  buildScoreLineYaml,
  type ContributeForm,
  type ContributeIssueType,
} from '@/services/contributeService';
import { openExternalUrl } from '@/services/updateService';
import { useRadarStore } from '@/stores/radar';

const props = defineProps<{
  show: boolean;
  school?: School | null;
  prefillLine?: ScoreLine | null;
  defaultType?: ContributeIssueType;
}>();

const emit = defineEmits<{
  'update:show': [val: boolean];
}>();

const store = useRadarStore();
const showSchoolPicker = ref(false);

const issueTypes: ContributeIssueType[] = [
  '补充分数线',
  '分数线有误',
  '院校信息有误',
  '考试科目有误',
];

const form = reactive<ContributeForm>({
  issueType: '补充分数线',
  schoolId: '',
  schoolName: '',
  year: 2026,
  majorCode: '085404',
  majorName: '计算机技术',
  degreeType: 'professional',
  total: '',
  politics: '',
  foreign: '',
  subject1: '',
  subject2: '',
  examType: 'unknown',
  sourceUrl: '',
  note: '',
});

function syncFromProps() {
  form.issueType = props.defaultType ?? (props.prefillLine ? '分数线有误' : '补充分数线');
  form.schoolId = props.school?.id ?? '';
  form.schoolName = props.school?.name ?? '';
  if (props.prefillLine) {
    form.year = props.prefillLine.year;
    form.majorCode = props.prefillLine.majorCode;
    form.majorName = props.prefillLine.majorName;
    form.degreeType = props.prefillLine.degreeType;
    form.total = String(props.prefillLine.total);
    form.politics = props.prefillLine.politics != null ? String(props.prefillLine.politics) : '';
    form.foreign = props.prefillLine.foreign != null ? String(props.prefillLine.foreign) : '';
    form.subject1 = props.prefillLine.subject1 != null ? String(props.prefillLine.subject1) : '';
    form.subject2 = props.prefillLine.subject2 != null ? String(props.prefillLine.subject2) : '';
    form.examType = props.prefillLine.examType;
    form.sourceUrl = props.prefillLine.sourceUrl;
  } else {
    form.year = 2026;
    form.majorCode = '085404';
    form.majorName = '计算机技术';
    form.degreeType = 'professional';
    form.total = '';
    form.politics = '';
    form.foreign = '';
    form.subject1 = '';
    form.subject2 = '';
    form.examType =
      props.school?.exam408 === true ? '408' : props.school?.exam408 === false ? '自命题' : 'unknown';
    form.sourceUrl = props.school?.gradSchoolUrl ?? '';
  }
  form.note = '';
}

watch(
  () => [props.show, props.school?.id, props.prefillLine?.year, props.prefillLine?.majorCode],
  ([visible]) => {
    if (visible) syncFromProps();
  },
  { immediate: true }
);

const schoolQuery = ref('');
const matchingSchools = computed(() => {
  const q = schoolQuery.value.trim().toLowerCase();
  const list = q
    ? store.schools.filter(
        (s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
      )
    : store.schools;
  return list.slice(0, 40);
});

const yamlPreview = computed(() => buildScoreLineYaml(form));

function selectSchool(s: School) {
  form.schoolId = s.id;
  form.schoolName = s.name;
  if (!form.sourceUrl) form.sourceUrl = s.gradSchoolUrl;
  showSchoolPicker.value = false;
}

async function copyYaml() {
  try {
    await navigator.clipboard.writeText(yamlPreview.value);
    showToast('YAML 片段已复制到剪贴板');
  } catch {
    showToast('复制失败，请手动长按下方代码块复制');
  }
}

async function submitIssue() {
  if (!form.schoolName.trim()) {
    showToast('请先选择或填写院校名称');
    return;
  }
  const src = form.sourceUrl.trim();
  if (!src || (!src.startsWith('http://') && !src.startsWith('https://'))) {
    showToast('请填写合法的官方来源链接（http/https）');
    return;
  }
  const url = buildContributeIssueUrl(form);
  await openExternalUrl(url);
}
</script>

<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    closeable
    :style="{ maxHeight: '86vh', padding: '18px 16px 24px', overflowY: 'auto' }"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <div class="sheet-title">数据纠错与贡献向导</div>
    <div class="sheet-sub">生成标准化 YAML（标为待核实）并预填 GitHub Issue</div>

    <div class="type-row">
      <button
        v-for="t in issueTypes"
        :key="t"
        class="glass-chip"
        :class="{ active: form.issueType === t }"
        @click="form.issueType = t"
      >
        {{ t }}
      </button>
    </div>

    <div class="form-grid">
      <div class="field-row">
        <label class="f-lbl">院校</label>
        <div v-if="school" class="f-static">{{ form.schoolName }} ({{ form.schoolId }})</div>
        <button v-else class="picker-btn" @click="showSchoolPicker = true">
          {{ form.schoolName ? `${form.schoolName} (${form.schoolId})` : '点击选择院校...' }}
        </button>
      </div>

      <div class="two-col">
        <div class="field-row">
          <label class="f-lbl">年份</label>
          <input v-model.number="form.year" type="number" class="f-input" />
        </div>
        <div class="field-row">
          <label class="f-lbl">学位类型</label>
          <div class="mini-seg">
            <button
              class="seg-btn"
              :class="{ active: form.degreeType === ('academic' as DegreeType) }"
              @click="form.degreeType = 'academic'"
            >
              学硕
            </button>
            <button
              class="seg-btn"
              :class="{ active: form.degreeType === ('professional' as DegreeType) }"
              @click="form.degreeType = 'professional'"
            >
              专硕
            </button>
          </div>
        </div>
      </div>

      <div class="two-col">
        <div class="field-row">
          <label class="f-lbl">专业代码</label>
          <input v-model="form.majorCode" type="text" placeholder="081200 / 085404" class="f-input" />
        </div>
        <div class="field-row">
          <label class="f-lbl">专业名称</label>
          <input v-model="form.majorName" type="text" placeholder="计算机技术" class="f-input" />
        </div>
      </div>

      <div class="two-col">
        <div class="field-row">
          <label class="f-lbl">总分线</label>
          <input v-model="form.total" type="number" placeholder="如 325" class="f-input" />
        </div>
        <div class="field-row">
          <label class="f-lbl">专业课科目</label>
          <div class="mini-seg">
            <button
              v-for="ex in (['408', '自命题', 'unknown'] as ExamType[])"
              :key="ex"
              class="seg-btn"
              :class="{ active: form.examType === ex }"
              @click="form.examType = ex"
            >
              {{ ex === 'unknown' ? '未知' : ex }}
            </button>
          </div>
        </div>
      </div>

      <div class="four-col">
        <input v-model="form.politics" type="number" placeholder="政治" class="f-input" />
        <input v-model="form.foreign" type="number" placeholder="外语" class="f-input" />
        <input v-model="form.subject1" type="number" placeholder="业务一" class="f-input" />
        <input v-model="form.subject2" type="number" placeholder="业务二" class="f-input" />
      </div>

      <div class="field-row">
        <label class="f-lbl">官方来源链接 <span class="req">*必填</span></label>
        <input
          v-model="form.sourceUrl"
          type="url"
          placeholder="https://yz.xxx.edu.cn/..."
          class="f-input"
        />
      </div>

      <div class="field-row">
        <label class="f-lbl">备注说明</label>
        <input v-model="form.note" type="text" placeholder="补充说明、复试要求等（选填）" class="f-input" />
      </div>
    </div>

    <div class="yaml-head">
      <span>YAML 预览 (confidence: unverified)</span>
      <button class="copy-link" @click="copyYaml">复制内容</button>
    </div>
    <pre class="yaml-box">{{ yamlPreview }}</pre>

    <div class="btn-row">
      <van-button block round plain type="primary" @click="copyYaml">复制 YAML</van-button>
      <van-button block round type="primary" @click="submitIssue">前往 GitHub 提交</van-button>
    </div>

    <van-popup
      v-model:show="showSchoolPicker"
      position="bottom"
      round
      :style="{ height: '65vh', padding: '14px' }"
    >
      <van-search v-model="schoolQuery" shape="round" placeholder="搜索院校名称或拼音 ID" />
      <div class="school-pick-list">
        <div
          v-for="s in matchingSchools"
          :key="s.id"
          class="pick-item"
          @click="selectSchool(s)"
        >
          <span>{{ s.name }}</span>
          <span class="pick-sub">{{ s.province }} · {{ s.id }}</span>
        </div>
      </div>
    </van-popup>
  </van-popup>
</template>

<style scoped>
.sheet-title {
  font-size: 17px;
  font-weight: 800;
}
.sheet-sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
  margin-bottom: 10px;
}
.type-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.form-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.two-col {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}
.four-col {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}
.field-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.f-lbl {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
}
.req {
  color: #ef4444;
}
.f-static,
.picker-btn,
.f-input {
  width: 100%;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--border-glass);
  background: var(--bg-glass-chip);
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
  text-align: left;
}
.picker-btn {
  cursor: pointer;
}
.mini-seg {
  display: flex;
  gap: 4px;
}
.seg-btn {
  flex: 1;
  padding: 8px 4px;
  border-radius: 10px;
  border: 1px solid var(--border-glass);
  background: var(--bg-glass-chip);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.seg-btn.active {
  background: var(--grad-985);
  color: #fff;
  border-color: transparent;
}
.yaml-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 12px;
  margin-bottom: 4px;
  font-size: 11px;
  color: var(--text-secondary);
  font-weight: 700;
}
.copy-link {
  border: none;
  background: transparent;
  color: var(--accent-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.yaml-box {
  margin: 0;
  padding: 10px;
  border-radius: 12px;
  background: var(--bg-glass-chip);
  font-size: 11px;
  line-height: 1.45;
  overflow-x: auto;
  color: var(--text-primary);
  user-select: all;
}
.btn-row {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 10px;
  margin-top: 14px;
}
.school-pick-list {
  overflow-y: auto;
  max-height: calc(65vh - 70px);
}
.pick-item {
  display: flex;
  justify-content: space-between;
  padding: 10px 6px;
  border-bottom: 1px solid var(--border-glass);
  font-size: 14px;
  cursor: pointer;
}
.pick-sub {
  font-size: 12px;
  color: var(--text-muted);
}
</style>
